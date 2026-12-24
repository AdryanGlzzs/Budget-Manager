import { useCallback, useEffect, useState, type FormEvent } from "react";
import { CalendarDays, Check, CreditCard, Plus, Trash2 } from "lucide-react";
import { useTranslation } from "react-i18next";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import { useThemeColors } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { api } from "../services/api";
import { formatCurrency } from "../utils/formatCurrency";

interface DebtInstallment {
  id: string;
  installmentNumber: number;
  dueDate: string;
  amount: string;
  principalAmount: string;
  interestAmount: string;
  status: "pending" | "paid";
  paidAt: string | null;
}

interface Debt {
  id: string;
  name: string;
  creditor: string;
  principal: string;
  monthlyInterestRate: string;
  installmentCount: number;
  installmentAmount: string;
  totalAmount: string;
  remainingAmount: string;
  status: "active" | "paid";
  installments: DebtInstallment[];
}

interface DebtForm {
  name: string;
  creditor: string;
  principal: string;
  monthlyInterestRate: string;
  installmentCount: string;
  firstDueDate: string;
}

const initialForm: DebtForm = {
  name: "",
  creditor: "",
  principal: "",
  monthlyInterestRate: "0",
  installmentCount: "1",
  firstDueDate: new Date().toISOString().slice(0, 10),
};

const Debts = () => {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const { accentColor, themeAccentColors } = useThemeColors();
  const theme = themeAccentColors[accentColor];
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [form, setForm] = useState<DebtForm>(initialForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [payingId, setPayingId] = useState<string | null>(null);

  const loadDebts = useCallback(async () => {
    try {
      const response = await api.get<{ data: Debt[] }>("/debts");
      setDebts(response.data.data);
    } catch (error) {
      console.error("Erro ao carregar dívidas:", error);
      showToast(t("debtsPage.loadError"), "error");
    } finally {
      setLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    void loadDebts();
  }, [loadDebts]);

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api.post("/debts", {
        ...form,
        principal: Number(form.principal),
        monthlyInterestRate: Number(form.monthlyInterestRate),
        installmentCount: Number(form.installmentCount),
      });
      setForm({ ...initialForm, firstDueDate: new Date().toISOString().slice(0, 10) });
      showToast(t("debtsPage.createSuccess"), "success");
      await loadDebts();
    } catch (error) {
      console.error("Erro ao cadastrar dívida:", error);
      showToast(t("debtsPage.createError"), "error");
    } finally {
      setSaving(false);
    }
  };

  const handlePay = async (debtId: string, installmentId: string) => {
    setPayingId(installmentId);
    try {
      await api.post(`/debts/${debtId}/installments/${installmentId}/pay`);
      showToast(t("debtsPage.paySuccess"), "success");
      await loadDebts();
    } catch (error) {
      console.error("Erro ao pagar parcela:", error);
      showToast(t("debtsPage.payError"), "error");
    } finally {
      setPayingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm(t("debtsPage.deleteConfirm"))) return;
    try {
      await api.delete(`/debts/${id}`);
      showToast(t("debtsPage.deleteSuccess"), "success");
      await loadDebts();
    } catch (error) {
      console.error("Erro ao excluir dívida:", error);
      showToast(t("debtsPage.deleteError"), "error");
    }
  };

  const dateLocale = i18n.language === "en" ? "en-US" : i18n.language === "es" ? "es-ES" : "pt-BR";
  const formatDate = (date: string) =>
    new Intl.DateTimeFormat(dateLocale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(date));
  const totalRemaining = debts.reduce((sum, debt) => sum + Number(debt.remainingAmount), 0);
  const activeDebts = debts.filter((debt) => debt.status === "active").length;
  const pendingInstallments = debts.reduce(
    (sum, debt) => sum + debt.installments.filter((installment) => installment.status === "pending").length,
    0,
  );

  return (
    <div className={`min-h-screen ${theme.bg} text-white overflow-hidden transition-colors duration-500`}>
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className={`absolute -left-50 -top-50 w-150 h-150 bg-linear-to-br ${theme.glow} rounded-full blur-[140px] opacity-80`} />
        <div className={`absolute -right-50 -bottom-50 w-150 h-150 bg-linear-to-tl ${theme.glow} rounded-full blur-[140px] opacity-80`} />
      </div>
      <div className="relative z-10">
        <div className="pb-20"><Header /></div>
        <div className="flex">
          <div className="lg:pr-60"><Sidebar open={sidebarOpen} setOpen={setSidebarOpen} /></div>
          <main className="flex-1 w-full p-4 sm:p-6 md:p-8 max-w-350">
            <header className="mb-8">
              <h1 className="text-3xl sm:text-4xl font-bold mb-2">{t("debtsPage.title")}</h1>
              <p className="text-gray-400">{t("debtsPage.subtitle")}</p>
            </header>

            <section className="grid gap-4 sm:grid-cols-3 mb-8" aria-label={t("debtsPage.summary")}>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <p className="text-sm text-gray-400">{t("debtsPage.remaining")}</p>
                <p className="mt-2 text-2xl font-semibold">{formatCurrency(totalRemaining)}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <p className="text-sm text-gray-400">{t("debtsPage.activeDebts")}</p>
                <p className="mt-2 text-2xl font-semibold">{activeDebts}</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
                <p className="text-sm text-gray-400">{t("debtsPage.pendingInstallments")}</p>
                <p className="mt-2 text-2xl font-semibold">{pendingInstallments}</p>
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6 mb-8">
              <h2 className="text-xl font-semibold mb-5 flex items-center gap-2">
                <Plus className="h-5 w-5" />{t("debtsPage.newDebt")}
              </h2>
              <form onSubmit={handleCreate} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <label className="text-sm text-gray-300">
                  {t("debtsPage.name")}
                  <input required minLength={2} maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-white" />
                </label>
                <label className="text-sm text-gray-300">
                  {t("debtsPage.creditor")}
                  <input required maxLength={100} value={form.creditor} onChange={(event) => setForm({ ...form, creditor: event.target.value })} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-white" />
                </label>
                <label className="text-sm text-gray-300">
                  {t("debtsPage.principal")}
                  <input required type="number" min="0.01" max="10000000" step="0.01" value={form.principal} onChange={(event) => setForm({ ...form, principal: event.target.value })} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-white" />
                </label>
                <label className="text-sm text-gray-300">
                  {t("debtsPage.monthlyInterestRate")}
                  <input required type="number" min="0" max="20" step="0.01" value={form.monthlyInterestRate} onChange={(event) => setForm({ ...form, monthlyInterestRate: event.target.value })} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-white" />
                </label>
                <label className="text-sm text-gray-300">
                  {t("debtsPage.installmentCount")}
                  <input required type="number" min="1" max="360" step="1" value={form.installmentCount} onChange={(event) => setForm({ ...form, installmentCount: event.target.value })} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-white" />
                </label>
                <label className="text-sm text-gray-300">
                  {t("debtsPage.firstDueDate")}
                  <input required type="date" value={form.firstDueDate} onChange={(event) => setForm({ ...form, firstDueDate: event.target.value })} className="mt-1.5 w-full rounded-lg border border-white/10 bg-black/20 px-3 py-2.5 text-white [color-scheme:dark]" />
                </label>
                <div className="sm:col-span-2 lg:col-span-3">
                  <button disabled={saving} className={`rounded-xl px-5 py-3 font-semibold ${theme.activeBg} disabled:opacity-60`}>
                    {saving ? t("debtsPage.saving") : t("debtsPage.create")}
                  </button>
                </div>
              </form>
            </section>

            <section>
              <h2 className="text-xl font-semibold mb-4">{t("debtsPage.listTitle")}</h2>
              {loading ? (
                <p className="text-gray-400">{t("debtsPage.loading")}</p>
              ) : debts.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/5 p-8 text-center text-gray-400">{t("debtsPage.empty")}</div>
              ) : (
                <div className="space-y-5">
                  {debts.map((debt) => (
                    <article key={debt.id} className="rounded-2xl border border-white/10 bg-white/5 p-5 sm:p-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <h3 className="text-lg font-semibold flex items-center gap-2"><CreditCard className="h-5 w-5 text-gray-400" />{debt.name}</h3>
                          <p className="mt-1 text-sm text-gray-400">{t("debtsPage.creditor")}: {debt.creditor}</p>
                        </div>
                        <button type="button" onClick={() => void handleDelete(debt.id)} aria-label={t("debtsPage.delete")} className="self-end rounded-lg p-2 text-gray-400 hover:bg-red-500/10 hover:text-red-400 sm:self-auto">
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-3 mt-5 sm:grid-cols-4">
                        <div><p className="text-xs text-gray-500">{t("debtsPage.principal")}</p><p className="mt-1">{formatCurrency(debt.principal)}</p></div>
                        <div><p className="text-xs text-gray-500">{t("debtsPage.total")}</p><p className="mt-1">{formatCurrency(debt.totalAmount)}</p></div>
                        <div><p className="text-xs text-gray-500">{t("debtsPage.remaining")}</p><p className="mt-1">{formatCurrency(debt.remainingAmount)}</p></div>
                        <div><p className="text-xs text-gray-500">{t("debtsPage.installmentAmount")}</p><p className="mt-1">{formatCurrency(debt.installmentAmount)} · {debt.monthlyInterestRate}%</p></div>
                      </div>
                      <div className="mt-5 divide-y divide-white/10 border-t border-white/10">
                        {debt.installments.map((installment) => (
                          <div key={installment.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                              <p className="font-medium">{t("debtsPage.installmentLabel", { current: installment.installmentNumber, total: debt.installmentCount })}</p>
                              <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-400">
                                <CalendarDays className="h-4 w-4" />{formatDate(installment.dueDate)}
                                <span className="ml-2">{t("debtsPage.principalPart")}: {formatCurrency(installment.principalAmount)}</span>
                                <span>· {t("debtsPage.interestPart")}: {formatCurrency(installment.interestAmount)}</span>
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-4 sm:justify-end">
                              <span className="font-semibold">{formatCurrency(installment.amount)}</span>
                              {installment.status === "paid" ? (
                                <span className="flex items-center gap-1 text-sm text-emerald-400"><Check className="h-4 w-4" />{t("debtsPage.paid")}</span>
                              ) : (
                                <button type="button" disabled={payingId === installment.id} onClick={() => void handlePay(debt.id, installment.id)} className={`rounded-lg px-3 py-2 text-sm font-medium ${theme.activeBg} disabled:opacity-60`}>
                                  {payingId === installment.id ? t("debtsPage.saving") : t("debtsPage.pay")}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </main>
        </div>
      </div>
    </div>
  );
};

export default Debts;

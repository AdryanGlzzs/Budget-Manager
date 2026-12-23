import { useCallback, useEffect, useState } from "react";
import { CalendarClock, Pause, Play, Plus, Trash2, X } from "lucide-react";
import { useTranslation } from "react-i18next";
import { api } from "../services/api";
import { useToast } from "../contexts/ToastContext";
import { formatCurrency } from "../utils/formatCurrency";
import { formatDate } from "../utils/formatDate";

type Frequency = "daily" | "weekly" | "monthly" | "yearly";
type TransactionType = "expense" | "revenue";

interface RecurringTransaction {
  id: string;
  name: string;
  category: string;
  amount: number | string;
  type: TransactionType;
  frequency: Frequency;
  nextRunAt: string;
  endAt: string | null;
  active: boolean;
}

interface RecurringTransactionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onChanged: () => void;
}

const getLocalDate = () => {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
};

export const RecurringTransactionsModal = ({
  isOpen,
  onClose,
  onChanged,
}: RecurringTransactionsModalProps) => {
  const { t } = useTranslation();
  const { showToast } = useToast();
  const [recurrences, setRecurrences] = useState<RecurringTransaction[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<TransactionType>("expense");
  const [frequency, setFrequency] = useState<Frequency>("monthly");
  const [startDate, setStartDate] = useState(getLocalDate);
  const [endDate, setEndDate] = useState("");

  const loadRecurrences = useCallback(async () => {
    try {
      setIsLoading(true);
      const response = await api.get("/transactions/recurring");
      setRecurrences(response.data?.data ?? []);
    } catch (error) {
      console.error("Erro ao carregar transações recorrentes:", error);
      showToast(t("transactions.recurring.loadError"), "error");
    } finally {
      setIsLoading(false);
    }
  }, [showToast, t]);

  useEffect(() => {
    if (isOpen) void loadRecurrences();
  }, [isOpen, loadRecurrences]);

  const resetForm = () => {
    setName("");
    setCategory("");
    setAmount("");
    setType("expense");
    setFrequency("monthly");
    setStartDate(getLocalDate());
    setEndDate("");
    setShowForm(false);
  };

  const handleCreate = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    try {
      setIsSaving(true);
      await api.post("/transactions/recurring", {
        name: name.trim(),
        category: category.trim(),
        amount: Number(amount),
        color: type === "revenue" ? "#22C55E" : "#EF4444",
        type,
        frequency,
        startDate,
        endDate: endDate || undefined,
      });
      showToast(t("transactions.recurring.saveSuccess"), "success");
      resetForm();
      await loadRecurrences();
      onChanged();
    } catch (error) {
      console.error("Erro ao criar transação recorrente:", error);
      showToast(t("transactions.recurring.saveError"), "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggle = async (recurrence: RecurringTransaction) => {
    try {
      await api.put(`/transactions/recurring/${recurrence.id}`, {
        active: !recurrence.active,
      });
      await loadRecurrences();
    } catch (error) {
      console.error("Erro ao alterar status da recorrência:", error);
      showToast(t("transactions.recurring.updateError"), "error");
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await api.delete(`/transactions/recurring/${id}`);
      await loadRecurrences();
      onChanged();
    } catch (error) {
      console.error("Erro ao excluir transação recorrente:", error);
      showToast(t("transactions.recurring.deleteError"), "error");
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
      <button
        type="button"
        aria-label={t("transactions.recurring.close")}
        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
        onClick={onClose}
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="recurring-transactions-title"
        className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl border border-white/10 bg-[#0a0a1a] p-6 shadow-2xl sm:p-8"
      >
        <header className="mb-6 flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <CalendarClock className="h-6 w-6 text-purple-400" />
            <div>
              <h2 id="recurring-transactions-title" className="text-xl font-bold">
                {t("transactions.recurring.title")}
              </h2>
              <p className="mt-1 text-sm text-gray-400">
                {t("transactions.recurring.subtitle")}
              </p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </header>

        <div className="mb-5 flex justify-end">
          <button
            type="button"
            onClick={() => setShowForm((visible) => !visible)}
            className="flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-semibold hover:bg-purple-500"
          >
            <Plus className="h-4 w-4" />
            {t("transactions.recurring.new")}
          </button>
        </div>

        {showForm && (
          <form onSubmit={handleCreate} className="mb-6 space-y-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <label className="block text-sm text-gray-300">
              {t("transactions.recurring.name")}
              <input
                required
                maxLength={100}
                value={name}
                onChange={(event) => setName(event.target.value)}
                className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white"
              />
            </label>

            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm text-gray-300">
                {t("transactions.recurring.category")}
                <input
                  required
                  maxLength={60}
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white"
                />
              </label>
              <label className="block text-sm text-gray-300">
                {t("transactions.recurring.amount")}
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white"
                />
              </label>
              <label className="block text-sm text-gray-300">
                {t("transactions.recurring.type")}
                <select
                  value={type}
                  onChange={(event) => setType(event.target.value as TransactionType)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#111122] px-3 py-2 text-white"
                >
                  <option value="expense">{t("transactions.filters.expenses")}</option>
                  <option value="revenue">{t("transactions.filters.revenue")}</option>
                </select>
              </label>
              <label className="block text-sm text-gray-300">
                {t("transactions.recurring.frequency")}
                <select
                  value={frequency}
                  onChange={(event) => setFrequency(event.target.value as Frequency)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#111122] px-3 py-2 text-white"
                >
                  {(["daily", "weekly", "monthly", "yearly"] as const).map((value) => (
                    <option key={value} value={value}>
                      {t(`transactions.recurring.frequencies.${value}`)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm text-gray-300">
                {t("transactions.recurring.startDate")}
                <input
                  required
                  type="date"
                  value={startDate}
                  onChange={(event) => setStartDate(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white"
                />
              </label>
              <label className="block text-sm text-gray-300">
                {t("transactions.recurring.endDate")}
                <input
                  type="date"
                  min={startDate}
                  value={endDate}
                  onChange={(event) => setEndDate(event.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-white"
                />
              </label>
            </div>

            <div className="flex justify-end gap-3">
              <button type="button" onClick={resetForm} className="rounded-lg px-4 py-2 text-sm text-gray-300 hover:bg-white/10">
                {t("transactions.recurring.cancel")}
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold hover:bg-purple-500 disabled:opacity-50"
              >
                {isSaving ? t("transactions.recurring.saving") : t("transactions.recurring.save")}
              </button>
            </div>
          </form>
        )}

        {isLoading ? (
          <p className="py-8 text-center text-sm text-gray-400">{t("transactions.recurring.loading")}</p>
        ) : recurrences.length === 0 ? (
          <p className="rounded-xl border border-white/10 bg-white/[0.03] py-8 text-center text-sm text-gray-400">
            {t("transactions.recurring.empty")}
          </p>
        ) : (
          <ul className="space-y-3">
            {recurrences.map((recurrence) => (
              <li key={recurrence.id} className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold">{recurrence.name}</p>
                  <p className="mt-1 text-xs text-gray-400">
                    {recurrence.category} · {t(`transactions.recurring.frequencies.${recurrence.frequency}`)}
                    {" · "}{t("transactions.recurring.nextRun", { date: formatDate(recurrence.nextRunAt) })}
                  </p>
                  <p className={`mt-1 text-sm font-semibold ${recurrence.type === "revenue" ? "text-emerald-400" : "text-rose-400"}`}>
                    {formatCurrency(Number(recurrence.amount))}
                    {!recurrence.active && ` · ${t("transactions.recurring.paused")}`}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggle(recurrence)}
                    aria-label={t(recurrence.active ? "transactions.recurring.pause" : "transactions.recurring.resume")}
                    className="rounded-lg p-2 text-gray-300 hover:bg-white/10"
                  >
                    {recurrence.active ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(recurrence.id)}
                    aria-label={t("transactions.recurring.delete")}
                    className="rounded-lg p-2 text-rose-400 hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

import {
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  ReferenceLine,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import {
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  Download,
  TrendingUp,
} from "lucide-react";
import Sidebar from "../components/Sidebar";
import Header from "../components/Header";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { UpgradeModal } from "../components/UpgradeModal";
import { useAuth } from "../contexts/authContext";
import { useThemeColors } from "../contexts/ThemeContext";
import { formatCurrency } from "../utils/formatCurrency";
import { formatDate } from "../utils/formatDate";
import { api } from "../services/api";
import type { TransactionProps } from "../components/TransactionModal";
import type { Goalsprops } from "../components/SavingGoalsModal";
import {
  forecastBalance,
  type ForecastRecurringTransaction,
} from "../utils/forecastBalance";

const Analytics = () => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { accentColor, themeAccentColors } = useThemeColors();
  const theme = themeAccentColors[accentColor];
  const [transaction, setTransaction] = useState<TransactionProps[]>([]);
  const [recurringTransactions, setRecurringTransactions] = useState<ForecastRecurringTransaction[]>([]);
  const [, setSavings] = useState<Goalsprops[]>([]);

  const [selectedPeriod, setSelectedPeriod] = useState<"6months" | "12months" | "thisYear" | "all">("6months");
  const [selectedView, setSelectedView] = useState<"visão geral" | "receita" | "despesas">("visão geral");
  const [selectedWeeklyMonth, setSelectedWeeklyMonth] = useState<string>("");
  const [forecastHorizon, setForecastHorizon] = useState<30 | 60 | 90>(30);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const { User } = useAuth();
  const isPro = User?.subscription?.plan === "Pro" || User?.subscription?.plan === "Business";

  const getTransactions = async () => {
    try {
      const response = await api.get('/transactions');
      if (response?.data?.data) {
        setTransaction(response.data.data);
      }
    } catch (error) {
      console.error("Erro ao carregar transações no Analytics:", error);
    }
  };

  const getSavingGoals = async () => {
    try {
      const response = await api.get('/savings-goals');
      if (response?.data?.data) {
        setSavings(response.data.data);
      }
    } catch (error) {
      console.error("Erro ao carregar metas no Analytics:", error);
    }
  };

  const getRecurringTransactions = async () => {
    try {
      const response = await api.get("/transactions/recurring");
      if (response?.data?.data) {
        setRecurringTransactions(response.data.data);
      }
    } catch (error) {
      console.error("Erro ao carregar recorrências para previsão:", error);
    }
  };

  useEffect(() => {
    getTransactions();
    getSavingGoals();
    getRecurringTransactions();
  }, []);

  const balanceForecast = forecastBalance(
    transaction,
    recurringTransactions,
    forecastHorizon,
  );
  const forecastEndDate = balanceForecast.points.at(-1)?.date;
  const forecastChange = balanceForecast.projectedBalance - balanceForecast.currentBalance;
  const hasForecastInputs = transaction.length > 0 || recurringTransactions.length > 0;
  const forecastChartData = balanceForecast.points.map((point) => ({
    ...point,
    label: formatDate(new Date(`${point.date}T12:00:00`), { month: "short", day: "numeric" }),
  }));
  const forecastTicks = forecastChartData.filter((_, index) =>
    index === 0 || index === forecastChartData.length - 1 || index % 15 === 0,
  ).map((point) => point.date);

  const isDateInPeriod = (dateStr?: string) => {
    if (!dateStr) return false;
    const [tYear, tMonth] = dateStr.split("T")[0].split("-").map(Number);
    if (!tYear || !tMonth) return false;

    const now = new Date();
    const curYear = now.getFullYear();
    const curMonth = now.getMonth();

    if (selectedPeriod === "6months") {
      const transDate = new Date(tYear, tMonth - 1, 1);
      const sixMonthsAgo = new Date(curYear, curMonth - 5, 1);
      return transDate >= sixMonthsAgo && transDate <= now;
    }
    if (selectedPeriod === "12months") {
      const transDate = new Date(tYear, tMonth - 1, 1);
      const twelveMonthsAgo = new Date(curYear, curMonth - 11, 1);
      return transDate >= twelveMonthsAgo && transDate <= now;
    }
    if (selectedPeriod === "thisYear") {
      return tYear === curYear;
    }
    return true;
  };

  const periodTransactions = transaction.filter((t) => isDateInPeriod(t.date));

  const revenues = periodTransactions.filter((t) => t.type === 'revenue');
  const expenses = periodTransactions.filter((t) => t.type === 'expense');

  const totalRevenue = revenues.reduce((acc, item) => acc + Number(item.amount), 0);
  const totalExpense = expenses.reduce((acc, item) => acc + Number(item.amount), 0);

  const savingRate = totalRevenue > 0 ? (((totalRevenue - totalExpense) / totalRevenue) * 100).toFixed(1) : "0.0";

  const topCategory = expenses.reduce((acc, t) => {
    const sum = (acc.totals[t.category] || 0) + Number(t.amount);
    acc.totals[t.category] = sum;
    if (sum > acc.amount) { acc.name = t.category; acc.amount = sum; }
    return acc;
  }, { name: "-", amount: 0, totals: {} as Record<string, number> });

  const topCategoryPercent = totalExpense > 0 ? ((topCategory.amount / totalExpense) * 100).toFixed(0) : "0";

  const months: string[] = (t("analytics.monthsShort", { returnObjects: true }) as string[]) || [
    "Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"
  ];

  const getMonthCount = () => {
    if (selectedPeriod === "6months") return 6;
    if (selectedPeriod === "12months") return 12;
    if (selectedPeriod === "thisYear") {
      return new Date().getMonth() + 1;
    }
    return 12;
  };

  const monthCount = getMonthCount();

  const monthlyData = Array.from({ length: monthCount }).map((_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (monthCount - 1 - index));
    const month = date.getMonth();
    const year = date.getFullYear();

    const monthTransactions = transaction.filter((t) => {
      if (!t.date) return false;
      const [tYear, tMonth] = t.date.split("T")[0].split("-").map(Number);
      return tMonth - 1 === month && tYear === year;
    });

    const income = monthTransactions
      .filter((t) => t.type === "revenue")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);

    const expense = monthTransactions
      .filter((t) => t.type === "expense")
      .reduce((acc, t) => acc + Number(t.amount || 0), 0);

    return {
      month: months[month] || String(month + 1),
      income,
      expense,
      savings: Math.max(0, income - expense),
    };
  });

  const currentMonthExpense = monthlyData[monthlyData.length - 1]?.expense || 0;
  const prevMonthExpense = monthlyData[monthlyData.length - 2]?.expense || 0;
  const expenseMoMChange = prevMonthExpense > 0
    ? (((currentMonthExpense - prevMonthExpense) / prevMonthExpense) * 100).toFixed(1)
    : null;

  const categoryColors: Record<string, string> = {
    Alimentação: "#6366F1",
    Transporte: "#06B6D4",
    Moradia: "#10B981",
    Saúde: "#EF4444",
    Educação: "#8B5CF6",
    Lazer: "#F59E0B",
    Compras: "#EC4899",
    Contas: "#F97316",
    Assinaturas: "#3B82F6",
    Investimentos: "#14B8A6",
    Viagens: "#A855F7",
    Outros: "#64748B",
  };

  const defaultPalette = [
    "#6366F1",
    "#06B6D4",
    "#10B981",
    "#F59E0B",
    "#EF4444",
    "#8B5CF6",
    "#EC4899",
    "#F97316",
    "#3B82F6",
    "#14B8A6",
  ];

  const categoryTotals = expenses.reduce((acc, t) => {
    const cat = t.category?.trim() || "Outros";
    const amount = Number(t.amount) || 0;

    if (!acc[cat]) {
      acc[cat] = {
        name: cat,
        value: 0,
        color:
          t.color ||
          categoryColors[cat] ||
          defaultPalette[Object.keys(acc).length % defaultPalette.length],
      };
    }

    acc[cat].value += amount;
    return acc;
  }, {} as Record<string, { name: string; value: number; color: string }>);

  const categorySpending = Object.values(categoryTotals)
    .map((item) => ({
      ...item,
      percentage: totalExpense > 0 ? Math.round((item.value / totalExpense) * 100) : 0,
    }))
    .sort((a, b) => b.value - a.value);

  const fullMonths: string[] = (t("analytics.monthsFull", { returnObjects: true }) as string[]) || [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro",
  ];

  const availableExpenseMonths = Array.from(
    new Set(
      expenses
        .filter((t) => t.date)
        .map((t) => {
          const [y, m] = t.date.split("T")[0].split("-").map(Number);
          return `${y}-${String(m).padStart(2, "0")}`;
        })
    )
  ).sort().reverse();

  const currentDate = new Date();
  const currentYear = currentDate.getFullYear();
  const currentMonth = currentDate.getMonth();

  let targetYear = currentYear;
  let targetMonth = currentMonth;

  if (selectedWeeklyMonth) {
    const [selYear, selMonth] = selectedWeeklyMonth.split("-").map(Number);
    if (!isNaN(selYear) && !isNaN(selMonth)) {
      targetYear = selYear;
      targetMonth = selMonth - 1;
    }
  } else {
    const hasExpensesThisMonth = expenses.some((t) => {
      if (!t.date) return false;
      const [tYear, tMonth] = t.date.split("T")[0].split("-").map(Number);
      return tMonth - 1 === currentMonth && tYear === currentYear;
    });

    if (!hasExpensesThisMonth && availableExpenseMonths.length > 0) {
      const [latestYear, latestMonth] = availableExpenseMonths[0].split("-").map(Number);
      if (!isNaN(latestYear) && !isNaN(latestMonth)) {
        targetYear = latestYear;
        targetMonth = latestMonth - 1;
      }
    }
  }

  const daysInTargetMonth = new Date(targetYear, targetMonth + 1, 0).getDate();

  const weeklyTargetExpenses = expenses.filter((t) => {
    if (!t.date) return false;
    const [tYear, tMonth] = t.date.split("T")[0].split("-").map(Number);
    return tMonth - 1 === targetMonth && tYear === targetYear;
  });

  let week1 = 0;
  let week2 = 0;
  let week3 = 0;
  let week4 = 0;
  let week5 = 0;

  weeklyTargetExpenses.forEach((t) => {
    const [, , tDay] = t.date.split("T")[0].split("-").map(Number);
    const amount = Number(t.amount) || 0;

    if (tDay >= 1 && tDay <= 7) {
      week1 += amount;
    } else if (tDay >= 8 && tDay <= 14) {
      week2 += amount;
    } else if (tDay >= 15 && tDay <= 21) {
      week3 += amount;
    } else if (tDay >= 22 && tDay <= 28) {
      week4 += amount;
    } else if (tDay >= 29) {
      week5 += amount;
    }
  });

  const weekLabel = t("analytics.weeklyPattern.week", "Semana");
  const weeklySpending: { week: string; spending: number; range: string }[] = [
    { week: `${weekLabel} 1`, spending: week1, range: "01 a 07" },
    { week: `${weekLabel} 2`, spending: week2, range: "08 a 14" },
    { week: `${weekLabel} 3`, spending: week3, range: "15 a 21" },
    { week: `${weekLabel} 4`, spending: week4, range: "22 a 28" },
  ];

  if (week5 > 0) {
    weeklySpending.push({
      week: `${weekLabel} 5`,
      spending: week5,
      range: `29 a ${daysInTargetMonth}`,
    });
  } else {
    weeklySpending[3].spending += week5;
    weeklySpending[3].range = `22 a ${daysInTargetMonth}`;
  }

  const incomeColors: Record<string, string> = {
    Salário: "#10B981",
    Salario: "#10B981",
    Freelancer: "#6366F1",
    Freelance: "#6366F1",
    Investimentos: "#F59E0B",
    Investimento: "#F59E0B",
    Rendimentos: "#14B8A6",
    Dividendos: "#10B981",
    Vendas: "#EC4899",
    Bônus: "#8B5CF6",
    Consultoria: "#3B82F6",
    Outros: "#06B6D4",
  };

  const revenueTotals = revenues.reduce((acc, t) => {
    const sourceName = t.name?.trim() || t.category?.trim() || "Outros";
    const amount = Number(t.amount) || 0;

    if (!acc[sourceName]) {
      acc[sourceName] = {
        source: sourceName,
        amount: 0,
        color:
          t.color ||
          incomeColors[sourceName] ||
          categoryColors[sourceName] ||
          defaultPalette[Object.keys(acc).length % defaultPalette.length],
      };
    }

    acc[sourceName].amount += amount;
    return acc;
  }, {} as Record<string, { source: string; amount: number; color: string }>);

  const incomeBreakdown = Object.values(revenueTotals)
    .map((item) => ({
      ...item,
      percentage: totalRevenue > 0 ? Math.round((item.amount / totalRevenue) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  const stats = [
    {
      label: t("analytics.stats.avgMonthlyRevenue"),
      value: formatCurrency(totalRevenue),
      change: "+8.2%",
      trend: "up",
    },
    {
      label: t("analytics.stats.avgMonthlyExpense"),
      value: formatCurrency(totalExpense),
      change: "-3.1%",
      trend: "down",
    },
    {
      label: t("analytics.stats.savingRate"),
      value: `${savingRate} %`,
      change: "+5.3%",
      trend: "up",
    },
    {
      label: t("analytics.stats.topExpenseCategory"),
      value: `${topCategory.name}`,
      change: `${topCategoryPercent}%`,
      trend: "neutral",
    },
  ];

  const viewOptions: { key: "visão geral" | "receita" | "despesas"; label: string }[] = [
    { key: "visão geral", label: t("analytics.views.overview") },
    { key: "receita", label: t("analytics.views.revenue") },
    { key: "despesas", label: t("analytics.views.expenses") },
  ];

  return (
    <div className={`min-h-screen ${theme.bg} text-white overflow-hidden transition-colors duration-500`}>
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className={`absolute -left-50 -top-50 w-150 h-150 bg-linear-to-br ${theme.glow} rounded-full blur-[140px] opacity-80 transition-all duration-700`}></div>
        <div className={`absolute -right-50 -top-50 w-150 h-150 bg-linear-to-bl ${theme.glow} rounded-full blur-[140px] opacity-80 transition-all duration-700`}></div>
        <div className={`absolute -left-50 -bottom-50 w-150 h-150 bg-linear-to-tr ${theme.glow} rounded-full blur-[140px] opacity-80 transition-all duration-700`}></div>
        <div className={`absolute -right-50 -bottom-50 w-150 h-150 bg-linear-to-tl ${theme.glow} rounded-full blur-[140px] opacity-80 transition-all duration-700`}></div>
      </div>

      <div className="relative z-10">
        <div>
          <Header />
        </div>

        <div className="flex">
          <div className="lg:pr-60">
            <Sidebar open={open} setOpen={setOpen} />
          </div>

          <main className="flex-1 p-4 md:p-8 max-w-350 mt-20">
            <div className="mb-8">
              <h1 className="text-[24px] md:text-[35px] font-bold mb-3">
                {t("analytics.title")}
              </h1>
              <p className="text-[14px] md:text-[16px] text-gray-400 w-full md:w-[50%]">
                {t("analytics.subtitle")}
              </p>
            </div>

            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 mb-8">
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 w-full md:w-auto">
                <select
                  value={selectedPeriod}
                  onChange={(e) => setSelectedPeriod(e.target.value as any)}
                  className="bg-white/5 border border-white/10 rounded-xl px-4 py-2.5 text-[14px] focus:outline-none backdrop-blur-sm hover:bg-white/10 transition-all cursor-pointer w-full sm:w-auto"
                >
                  <option value="6months" className="bg-[#0a0a14] text-white">
                    {t("analytics.periods.sixMonths")}
                  </option>
                  <option value="12months" className="bg-[#0a0a14] text-white">
                    {t("analytics.periods.twelveMonths")}
                  </option>
                  <option value="thisYear" className="bg-[#0a0a14] text-white">
                    {t("analytics.periods.thisYear")}
                  </option>
                  <option value="all" className="bg-[#0a0a14] text-white">
                    {t("analytics.periods.all")}
                  </option>
                </select>

                <div className="flex items-center gap-2 bg-white/5 p-1 rounded-xl w-full sm:w-auto">
                  {viewOptions.map((view) => (
                    <button
                      key={view.key}
                      onClick={() => setSelectedView(view.key)}
                      className={`px-3 md:px-4 py-2 rounded-lg text-[13px] md:text-[14px] font-medium capitalize transition-all flex-1 sm:flex-none cursor-pointer ${
                        selectedView === view.key
                          ? theme.activeBg
                          : "text-gray-400 hover:text-white hover:bg-white/5"
                      }`}
                    >
                      {view.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                onClick={() => {
                  if (!isPro) {
                    setUpgradeModalOpen(true);
                  } else {
                    window.print();
                  }
                }}
                className={`flex items-center justify-center gap-2 px-5 py-2.5 ${theme.activeBg} rounded-xl text-[14px] font-semibold transition-all hover:scale-[1.02] w-full sm:w-auto cursor-pointer`}
              >
                <Download className="w-4 h-4" />
                {t("analytics.exportReport")}
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5 mb-8">
              {stats.map((stat, index) => (
                <div key={index} className="relative group">
                  <div className={`absolute inset-0 bg-linear-to-br ${theme.glow} rounded-2xl blur-xl opacity-0 group-hover:opacity-100 transition-all duration-300`}></div>
                  <div className="relative bg-gradient-to-br from-white/10 to-white/[0.02] p-5 rounded-2xl border border-white/10 backdrop-blur-sm hover:border-white/20 transition-all">
                    <div className="text-[13px] text-gray-400 mb-2">
                      {stat.label}
                    </div>
                    <div className="text-[20px] md:text-[28px] font-bold mb-2">
                      {stat.value}
                    </div>
                    <div
                      className={`text-[13px] flex items-center gap-1 ${
                        stat.trend === "up"
                          ? "text-green-400"
                          : stat.trend === "down"
                            ? "text-red-400"
                            : "text-gray-400"
                      }`}
                    >
                      {stat.trend === "up" ? (
                        <ArrowUpRight className="w-3 h-3" />
                      ) : stat.trend === "down" ? (
                        <ArrowDownRight className="w-3 h-3" />
                      ) : null}
                      {stat.change}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
              <div className="relative group md:col-span-2">
                <div className="absolute inset-0 bg-gradient-to-br from-purple-500/10 via-transparent to-cyan-500/10 rounded-2xl blur-xl opacity-0 group-hover:opacity-100 transition-all duration-300"></div>
                <div className="relative bg-gradient-to-br from-white/10 to-white/[0.02] p-6 rounded-2xl border border-white/10 backdrop-blur-sm hover:border-white/20 transition-all">
                  <div className="flex items-center justify-between mb-6">
                    <div>
                      <h2 className="text-[20px] font-semibold mb-2">
                        {t("analytics.trendChart.title")}
                      </h2>
                      <div className="flex items-center gap-4 text-[13px]">
                        {(selectedView === "visão geral" || selectedView === "receita") && (
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 bg-green-500 rounded-sm"></div>
                            <span className="text-gray-400">{t("analytics.trendChart.income")}</span>
                          </div>
                        )}
                        {(selectedView === "visão geral" || selectedView === "despesas") && (
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 bg-red-500 rounded-sm"></div>
                            <span className="text-gray-400">{t("analytics.trendChart.expense")}</span>
                          </div>
                        )}
                        {selectedView === "visão geral" && (
                          <div className="flex items-center gap-2">
                            <div className="w-3 h-3 bg-purple-500 rounded-sm"></div>
                            <span className="text-gray-400">{t("analytics.trendChart.savings")}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <ResponsiveContainer width="100%" height={300}>
                    <AreaChart data={monthlyData}>
                      <defs>
                        <linearGradient
                          id="colorIncome"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="#10B981"
                            stopOpacity={0.3}
                          />
                          <stop
                            offset="95%"
                            stopColor="#10B981"
                            stopOpacity={0}
                          />
                        </linearGradient>
                        <linearGradient
                          id="colorExpense"
                          x1="0"
                          y1="0"
                          x2="0"
                          y2="1"
                        >
                          <stop
                            offset="5%"
                            stopColor="#EF4444"
                            stopOpacity={0.3}
                          />
                          <stop
                            offset="95%"
                            stopColor="#EF4444"
                            stopOpacity={0}
                          />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        stroke="#1a1a2e"
                        vertical={false}
                      />
                      <XAxis
                        dataKey="month"
                        stroke="#6B7280"
                        style={{ fontSize: "12px" }}
                      />
                      <YAxis stroke="#6B7280" style={{ fontSize: "12px" }} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "#0a0a14",
                          border: "1px solid rgba(255,255,255,0.1)",
                          borderRadius: "12px",
                        }}
                        formatter={(value: any, name: any) => [
                          formatCurrency(Number(value) || 0),
                          name === "income"
                            ? t("analytics.trendChart.income")
                            : name === "expense"
                              ? t("analytics.trendChart.expense")
                              : name === "savings"
                                ? t("analytics.trendChart.savings")
                                : name,
                        ]}
                      />
                      {(selectedView === "visão geral" || selectedView === "receita") && (
                        <Area
                          type="monotone"
                          dataKey="income"
                          name="income"
                          stroke="#10B981"
                          strokeWidth={2}
                          fillOpacity={1}
                          fill="url(#colorIncome)"
                        />
                      )}
                      {(selectedView === "visão geral" || selectedView === "despesas") && (
                        <Area
                          type="monotone"
                          dataKey="expense"
                          name="expense"
                          stroke="#EF4444"
                          strokeWidth={2}
                          fillOpacity={1}
                          fill="url(#colorExpense)"
                        />
                      )}
                      {selectedView === "visão geral" && (
                        <Line
                          type="monotone"
                          dataKey="savings"
                          name="savings"
                          stroke="#6366F1"
                          strokeWidth={2}
                          dot={false}
                        />
                      )}
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              <div className="relative group md:col-span-2">
                <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/10 via-transparent to-cyan-500/10 rounded-2xl blur-xl opacity-0 group-hover:opacity-100 transition-all duration-300"></div>
                <div className="relative bg-gradient-to-br from-white/10 to-white/[0.02] p-6 rounded-2xl border border-white/10 backdrop-blur-sm">
                  <div className="flex flex-col gap-5">
                    <div className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-4">
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <TrendingUp className="w-5 h-5 text-emerald-400" />
                          <h2 className="text-[20px] font-semibold">
                            {t("analytics.forecast.title")}
                          </h2>
                        </div>
                        <p className="text-[13px] text-gray-400 max-w-2xl">
                          {t("analytics.forecast.description")}
                        </p>
                      </div>
                      <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl shrink-0">
                        {([30, 60, 90] as const).map((days) => (
                          <button
                            key={days}
                            type="button"
                            onClick={() => setForecastHorizon(days)}
                            className={`px-3 py-2 rounded-lg text-[13px] font-medium transition-all ${
                              forecastHorizon === days
                                ? theme.activeBg
                                : "text-gray-400 hover:text-white hover:bg-white/5"
                            }`}
                          >
                            {t("analytics.forecast.days", { count: days })}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <p className="text-xs text-gray-400">{t("analytics.forecast.currentBalance")}</p>
                        <p className="mt-1 text-xl font-bold">{formatCurrency(balanceForecast.currentBalance)}</p>
                      </div>
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4">
                        <p className="text-xs text-gray-400">
                          {t("analytics.forecast.projectedBalance", { date: forecastEndDate
                            ? formatDate(new Date(`${forecastEndDate}T12:00:00`))
                            : "" })}
                        </p>
                        <p className={`mt-1 text-xl font-bold ${forecastChange >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          {formatCurrency(balanceForecast.projectedBalance)}
                        </p>
                        <p className={`mt-1 text-xs ${forecastChange >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                          {t("analytics.forecast.change", { amount: formatCurrency(forecastChange) })}
                        </p>
                      </div>
                    </div>

                    {hasForecastInputs ? (
                      <ResponsiveContainer width="100%" height={280}>
                        <AreaChart data={forecastChartData}>
                          <defs>
                            <linearGradient id="forecastBalanceFill" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#10B981" stopOpacity={0.3} />
                              <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid strokeDasharray="3 3" stroke="#1a1a2e" vertical={false} />
                          <XAxis
                            dataKey="date"
                            ticks={forecastTicks}
                            tickFormatter={(value: string) =>
                              formatDate(new Date(`${value}T12:00:00`), { month: "short", day: "numeric" })
                            }
                            stroke="#6B7280"
                            style={{ fontSize: "11px" }}
                          />
                          <YAxis
                            stroke="#6B7280"
                            style={{ fontSize: "11px" }}
                            tickFormatter={(value: number) => formatCurrency(value)}
                            width={90}
                          />
                          <Tooltip
                            labelFormatter={(value: string) =>
                              formatDate(new Date(`${value}T12:00:00`))
                            }
                            formatter={(value: number | undefined) => [
                              formatCurrency(Number(value) || 0),
                              t("analytics.forecast.balance"),
                            ]}
                            contentStyle={{
                              backgroundColor: "#0a0a14",
                              border: "1px solid rgba(255,255,255,0.1)",
                              borderRadius: "12px",
                            }}
                          />
                          <ReferenceLine
                            y={balanceForecast.currentBalance}
                            stroke="#9CA3AF"
                            strokeDasharray="4 4"
                          />
                          <Area
                            type="monotone"
                            dataKey="balance"
                            name="balance"
                            stroke="#10B981"
                            strokeWidth={2}
                            fill="url(#forecastBalanceFill)"
                          />
                        </AreaChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="rounded-xl border border-white/10 bg-white/[0.03] py-12 text-center text-sm text-gray-400">
                        {t("analytics.forecast.empty")}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              <div className="relative group">
                <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 via-transparent to-purple-500/10 rounded-2xl blur-xl opacity-0 group-hover:opacity-100 transition-all duration-300"></div>
                <div className="relative bg-gradient-to-br from-white/10 to-white/[0.02] p-6 rounded-2xl border border-white/10 backdrop-blur-sm hover:border-white/20 transition-all">
                  <h2 className="text-[20px] font-semibold mb-6">
                    {t("analytics.categoryChart.title")}
                  </h2>

                  {categorySpending.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-gray-400">
                      <p className="text-[14px]">{t("analytics.categoryChart.empty")}</p>
                    </div>
                  ) : (
                    <div className="flex flex-col sm:flex-row items-center gap-6">
                      <div className="w-40 h-40 sm:w-48 sm:h-48">
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={categorySpending}
                              cx="50%"
                              cy="50%"
                              innerRadius={60}
                              outerRadius={85}
                              paddingAngle={3}
                              dataKey="value"
                            >
                              {categorySpending.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry.color} />
                              ))}
                            </Pie>
                            <Tooltip
                              contentStyle={{
                                backgroundColor: "#0a0a14",
                                border: "1px solid rgba(255,255,255,0.1)",
                                borderRadius: "12px",
                              }}
                              formatter={(value: any) => [
                                formatCurrency(Number(value) || 0),
                                t("analytics.categoryChart.spent"),
                              ]}
                            />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>

                      <div className="space-y-3 flex-1 max-h-56 overflow-y-auto pr-1">
                        {categorySpending.map((item) => (
                          <div
                            key={item.name}
                            className="flex items-center justify-between"
                          >
                            <div className="flex items-center gap-2">
                              <div
                                className="w-3 h-3 rounded-full shrink-0"
                                style={{
                                  backgroundColor: item.color,
                                  boxShadow: `0 0 8px ${item.color}40`,
                                }}
                              ></div>
                              <span className="text-[14px] text-gray-400 truncate max-w-[120px]">
                                {item.name}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-[13px] text-gray-500">
                                {formatCurrency(item.value)}
                              </span>
                              <span className="text-[14px] font-medium">
                                {item.percentage}%
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              <div className="relative group">
                <div className="absolute inset-0 bg-gradient-to-br from-blue-500/10 via-transparent to-purple-500/10 rounded-2xl blur-xl opacity-0 group-hover:opacity-100 transition-all duration-300"></div>
                <div className="relative bg-gradient-to-br from-white/10 to-white/[0.02] p-6 rounded-2xl border border-white/10 backdrop-blur-sm hover:border-white/20 transition-all">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
                    <div>
                      <h2 className="text-[20px] font-semibold">
                        {t("analytics.weeklyPattern.title")}
                      </h2>
                      <p className="text-[12px] text-gray-400 mt-0.5">
                        {fullMonths[targetMonth] || String(targetMonth + 1)} de {targetYear}
                      </p>
                    </div>

                    {availableExpenseMonths.length > 1 && (
                      <select
                        value={selectedWeeklyMonth || `${targetYear}-${String(targetMonth + 1).padStart(2, "0")}`}
                        onChange={(e) => setSelectedWeeklyMonth(e.target.value)}
                        className="bg-white/5 border border-white/10 rounded-xl px-3 py-1.5 text-[12px] text-gray-300 focus:outline-none backdrop-blur-sm hover:bg-white/10 transition-all cursor-pointer self-start sm:self-auto"
                      >
                        {availableExpenseMonths.map((ym) => {
                          const [y, m] = ym.split("-").map(Number);
                          return (
                            <option key={ym} value={ym} className="bg-[#0a0a14] text-white">
                              {fullMonths[m - 1] || String(m)} {y}
                            </option>
                          );
                        })}
                      </select>
                    )}
                  </div>

                  {weeklyTargetExpenses.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-[240px] text-gray-400">
                      <p className="text-[14px]">{t("analytics.weeklyPattern.empty")}</p>
                    </div>
                  ) : (
                    <ResponsiveContainer width="100%" height={240}>
                      <BarChart data={weeklySpending}>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          stroke="#1a1a2e"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="week"
                          stroke="#6B7280"
                          style={{ fontSize: "12px" }}
                        />
                        <YAxis stroke="#6B7280" style={{ fontSize: "12px" }} />
                        <Tooltip
                          contentStyle={{
                            backgroundColor: "#0a0a14",
                            border: "1px solid rgba(255,255,255,0.1)",
                            borderRadius: "12px",
                          }}
                          formatter={(value: any) => [
                            formatCurrency(Number(value) || 0),
                            t("analytics.weeklyPattern.spending"),
                          ]}
                          labelFormatter={(label: any, payload: any) => {
                            const item = payload?.[0]?.payload;
                            return item?.range ? `${label} (${t("analytics.weeklyPattern.days")} ${item.range})` : label;
                          }}
                        />
                        <Bar
                          dataKey="spending"
                          fill="url(#barGradient)"
                          radius={[8, 8, 0, 0]}
                        />
                        <defs>
                          <linearGradient
                            id="barGradient"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop offset="0%" stopColor="#6366F1" />
                            <stop offset="100%" stopColor="#06B6D4" />
                          </linearGradient>
                        </defs>
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>

              <div className="relative group md:col-span-2">
                <div className="absolute inset-0 bg-gradient-to-br from-green-500/10 via-transparent to-purple-500/10 rounded-2xl blur-xl opacity-0 group-hover:opacity-100 transition-all duration-300"></div>
                <div className="relative bg-gradient-to-br from-white/10 to-white/[0.02] p-6 rounded-2xl border border-white/10 backdrop-blur-sm hover:border-white/20 transition-all">
                  <div className="flex items-center justify-between mb-6">
                    <h2 className="text-[20px] font-semibold">
                      {t("analytics.incomeBreakdown.title")}
                    </h2>
                    {totalRevenue > 0 && (
                      <span className="text-[13px] text-gray-400">
                        {t("analytics.incomeBreakdown.total")}: <strong className="text-emerald-400">{formatCurrency(totalRevenue)}</strong>
                      </span>
                    )}
                  </div>

                  {incomeBreakdown.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-12 text-gray-400">
                      <p className="text-[14px]">{t("analytics.incomeBreakdown.empty")}</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 md:gap-5">
                      {incomeBreakdown.map((source, index) => (
                        <div
                          key={index}
                          className="bg-white/5 p-5 rounded-xl border border-white/10 hover:bg-white/10 transition-all"
                        >
                          <div className="flex items-center justify-between mb-4">
                            <div
                              className="w-12 h-12 rounded-xl flex items-center justify-center shadow-lg"
                              style={{
                                backgroundColor: `${source.color}20`,
                                boxShadow: `0 4px 12px ${source.color}20`,
                              }}
                            >
                              <DollarSign
                                className="w-6 h-6"
                                style={{ color: source.color }}
                              />
                            </div>
                            {totalRevenue > 0 && (
                              <span
                                className="text-[12px] font-semibold px-2 py-0.5 rounded-md"
                                style={{
                                  backgroundColor: `${source.color}15`,
                                  color: source.color,
                                }}
                              >
                                {source.percentage}%
                              </span>
                            )}
                          </div>
                          <div className="text-[14px] text-gray-400 mb-2 truncate" title={source.source}>
                            {source.source}
                          </div>
                          <div className="text-[20px] md:text-[24px] font-bold">
                            {formatCurrency(source.amount)}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="relative group">
              <div className="absolute inset-0 bg-gradient-to-br from-yellow-500/10 via-transparent to-orange-500/10 rounded-2xl blur-xl opacity-0 group-hover:opacity-100 transition-all duration-300"></div>
              <div className="relative bg-gradient-to-br from-white/10 to-white/[0.02] p-6 rounded-2xl border border-white/10 backdrop-blur-sm">
                <h2 className="text-[20px] font-semibold mb-6">
                  {t("analytics.insights.title")}
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 md:gap-5">
                  <div className="bg-white/5 p-5 rounded-xl border border-white/10">
                    <div className="flex items-start gap-3">
                      {Number(savingRate) >= 20 ? (
                        <>
                          <div className="w-2 h-2 bg-green-400 rounded-full mt-2 shrink-0"></div>
                          <div>
                            <div className="text-[15px] font-medium mb-2">
                              {t("analytics.insights.strongSavingsTitle")}
                            </div>
                            <div className="text-[13px] text-gray-400 leading-relaxed">
                              {t("analytics.insights.strongSavingsDesc", {
                                rate: savingRate,
                                surplus: formatCurrency(totalRevenue - totalExpense),
                              })}
                            </div>
                          </div>
                        </>
                      ) : Number(savingRate) > 0 ? (
                        <>
                          <div className="w-2 h-2 bg-yellow-400 rounded-full mt-2 shrink-0"></div>
                          <div>
                            <div className="text-[15px] font-medium mb-2">
                              {t("analytics.insights.moderateSavingsTitle", { rate: savingRate })}
                            </div>
                            <div className="text-[13px] text-gray-400 leading-relaxed">
                              {t("analytics.insights.moderateSavingsDesc", {
                                rate: savingRate,
                                surplus: formatCurrency(totalRevenue - totalExpense),
                              })}
                            </div>
                          </div>
                        </>
                      ) : totalRevenue > 0 && totalExpense > totalRevenue ? (
                        <>
                          <div className="w-2 h-2 bg-red-400 rounded-full mt-2 shrink-0"></div>
                          <div>
                            <div className="text-[15px] font-medium mb-2">
                              {t("analytics.insights.deficitTitle")}
                            </div>
                            <div className="text-[13px] text-gray-400 leading-relaxed">
                              {t("analytics.insights.deficitDesc", {
                                deficit: formatCurrency(totalExpense - totalRevenue),
                              })}
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="w-2 h-2 bg-gray-400 rounded-full mt-2 shrink-0"></div>
                          <div>
                            <div className="text-[15px] font-medium mb-2">
                              {t("analytics.insights.savingsEmptyTitle")}
                            </div>
                            <div className="text-[13px] text-gray-400 leading-relaxed">
                              {t("analytics.insights.savingsEmptyDesc")}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="bg-white/5 p-5 rounded-xl border border-white/10">
                    <div className="flex items-start gap-3">
                      {topCategory.name !== "-" ? (
                        <>
                          <div className="w-2 h-2 bg-yellow-400 rounded-full mt-2 shrink-0"></div>
                          <div>
                            <div className="text-[15px] font-medium mb-2">
                              {t("analytics.insights.topCategoryTitle", { category: topCategory.name })}
                            </div>
                            <div className="text-[13px] text-gray-400 leading-relaxed">
                              {t("analytics.insights.topCategoryDesc", {
                                category: topCategory.name,
                                percent: topCategoryPercent,
                                amount: formatCurrency(topCategory.amount),
                              })}
                            </div>
                          </div>
                        </>
                      ) : (
                        <>
                          <div className="w-2 h-2 bg-gray-400 rounded-full mt-2 shrink-0"></div>
                          <div>
                            <div className="text-[15px] font-medium mb-2">
                              {t("analytics.insights.topCategoryEmptyTitle")}
                            </div>
                            <div className="text-[13px] text-gray-400 leading-relaxed">
                              {t("analytics.insights.topCategoryEmptyDesc")}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="bg-white/5 p-5 rounded-xl border border-white/10">
                    <div className="flex items-start gap-3">
                      <div className="w-2 h-2 bg-purple-400 rounded-full mt-2 shrink-0"></div>
                      <div>
                        <div className="text-[15px] font-medium mb-2">
                          {incomeBreakdown.length > 1
                            ? t("analytics.insights.diversifiedIncomeTitle")
                            : t("analytics.insights.singleIncomeTitle")}
                        </div>
                        <div className="text-[13px] text-gray-400 leading-relaxed">
                          {incomeBreakdown.length > 1
                            ? t("analytics.insights.diversifiedIncomeDesc", {
                                count: incomeBreakdown.length,
                                total: formatCurrency(totalRevenue),
                              })
                            : incomeBreakdown.length === 1
                              ? t("analytics.insights.singleIncomeDesc", {
                                  source: incomeBreakdown[0].source,
                                  amount: formatCurrency(incomeBreakdown[0].amount),
                                })
                              : t("analytics.insights.incomeEmptyDesc")}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="bg-white/5 p-5 rounded-xl border border-white/10">
                    <div className="flex items-start gap-3">
                      {expenseMoMChange !== null ? (
                        Number(expenseMoMChange) <= 0 ? (
                          <>
                            <div className="w-2 h-2 bg-green-400 rounded-full mt-2 shrink-0"></div>
                            <div>
                              <div className="text-[15px] font-medium mb-2">
                                {t("analytics.insights.expenseReductionTitle", {
                                  change: Math.abs(Number(expenseMoMChange)),
                                })}
                              </div>
                              <div className="text-[13px] text-gray-400 leading-relaxed">
                                {t("analytics.insights.expenseReductionDesc", {
                                  change: Math.abs(Number(expenseMoMChange)),
                                  current: formatCurrency(currentMonthExpense),
                                  prev: formatCurrency(prevMonthExpense),
                                })}
                              </div>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="w-2 h-2 bg-orange-400 rounded-full mt-2 shrink-0"></div>
                            <div>
                              <div className="text-[15px] font-medium mb-2">
                                {t("analytics.insights.expenseIncreaseTitle", {
                                  change: expenseMoMChange,
                                })}
                              </div>
                              <div className="text-[13px] text-gray-400 leading-relaxed">
                                {t("analytics.insights.expenseIncreaseDesc", {
                                  change: expenseMoMChange,
                                  current: formatCurrency(currentMonthExpense),
                                  prev: formatCurrency(prevMonthExpense),
                                })}
                              </div>
                            </div>
                          </>
                        )
                      ) : (
                        <>
                          <div className="w-2 h-2 bg-cyan-400 rounded-full mt-2 shrink-0"></div>
                          <div>
                            <div className="text-[15px] font-medium mb-2">
                              {t("analytics.insights.expenseComparisonEmptyTitle")}
                            </div>
                            <div className="text-[13px] text-gray-400 leading-relaxed">
                              {t("analytics.insights.expenseComparisonEmptyDesc")}
                            </div>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>

      <UpgradeModal
        isOpen={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        featureName="Relatórios Avançados"
        description="A exportação de relatórios analíticos completos (PDF/CSV) e AI Insights são recursos exclusivos dos planos Pro e Business."
      />
    </div>
  );
};

export default Analytics;

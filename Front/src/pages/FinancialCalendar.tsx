import { useCallback, useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, CreditCard, Repeat2, Receipt } from "lucide-react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Header from "../components/Header";
import Sidebar from "../components/Sidebar";
import { useThemeColors } from "../contexts/ThemeContext";
import { useToast } from "../contexts/ToastContext";
import { api } from "../services/api";
import { formatCurrency } from "../utils/formatCurrency";

type EventSource = "transaction" | "recurring" | "installment";
type TransactionType = "expense" | "revenue";

interface CalendarEvent {
  id: string;
  title: string;
  date: string;
  amount: number;
  transactionType: TransactionType;
  category: string;
  source: EventSource;
  status: "completed" | "pending" | "scheduled";
  color: string;
}

interface CalendarCell {
  date: Date;
  dateKey: string;
  inMonth: boolean;
}

const toDateKey = (date: Date) => date.toISOString().slice(0, 10);
const toLocalDateKey = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

function getCalendarGrid(month: Date): { cells: CalendarCell[]; start: string; end: string } {
  const firstDay = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth(), 1));
  const leadingDays = (firstDay.getUTCDay() + 6) % 7;
  const gridStart = new Date(firstDay);
  gridStart.setUTCDate(gridStart.getUTCDate() - leadingDays);

  const daysInMonth = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 0)).getUTCDate();
  const cellCount = Math.ceil((leadingDays + daysInMonth) / 7) * 7;
  const cells = Array.from({ length: cellCount }, (_, index) => {
    const date = new Date(gridStart);
    date.setUTCDate(gridStart.getUTCDate() + index);
    return {
      date,
      dateKey: toDateKey(date),
      inMonth: date.getUTCMonth() === month.getUTCMonth(),
    };
  });
  const gridEnd = new Date(gridStart);
  gridEnd.setUTCDate(gridStart.getUTCDate() + cellCount);

  return {
    cells,
    start: toDateKey(gridStart),
    end: toDateKey(gridEnd),
  };
}

const sourceIcon: Record<EventSource, typeof Receipt> = {
  transaction: Receipt,
  recurring: Repeat2,
  installment: CreditCard,
};

const FinancialCalendar = () => {
  const { t, i18n } = useTranslation();
  const { showToast } = useToast();
  const { accentColor, themeAccentColors } = useThemeColors();
  const theme = themeAccentColors[accentColor];
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const now = new Date();
    return new Date(Date.UTC(now.getFullYear(), now.getMonth(), 1));
  });
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [enabledSources, setEnabledSources] = useState<Record<EventSource, boolean>>({
    transaction: true,
    recurring: true,
    installment: true,
  });
  const grid = useMemo(() => getCalendarGrid(visibleMonth), [visibleMonth]);
  const locale = i18n.language.startsWith("en") ? "en-US" : i18n.language.startsWith("es") ? "es-ES" : "pt-BR";

  const loadEvents = useCallback(async () => {
    setLoading(true);
    try {
      const response = await api.get<{ data: CalendarEvent[] }>("/calendar", {
        params: { start: grid.start, end: grid.end },
      });
      setEvents(response.data.data);
    } catch (error) {
      console.error("Erro ao carregar calendário financeiro:", error);
      showToast(t("calendarPage.loadError"), "error");
    } finally {
      setLoading(false);
    }
  }, [grid.end, grid.start, showToast, t]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  const visibleEvents = useMemo(
    () => events.filter((event) => enabledSources[event.source]),
    [enabledSources, events],
  );
  const eventsByDate = useMemo(() => {
    const result = new Map<string, CalendarEvent[]>();
    for (const event of visibleEvents) {
      const dayEvents = result.get(event.date) ?? [];
      dayEvents.push(event);
      result.set(event.date, dayEvents);
    }
    return result;
  }, [visibleEvents]);

  const monthPrefix = `${visibleMonth.getUTCFullYear()}-${String(visibleMonth.getUTCMonth() + 1).padStart(2, "0")}`;
  const monthEvents = visibleEvents.filter((event) => event.date.startsWith(`${monthPrefix}-`));
  const revenueTotal = monthEvents
    .filter((event) => event.transactionType === "revenue")
    .reduce((sum, event) => sum + event.amount, 0);
  const expenseTotal = monthEvents
    .filter((event) => event.transactionType === "expense")
    .reduce((sum, event) => sum + event.amount, 0);
  const monthTitle = new Intl.DateTimeFormat(locale, {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(visibleMonth);
  const weekdays = Array.from({ length: 7 }, (_, index) =>
    new Intl.DateTimeFormat(locale, { weekday: "short", timeZone: "UTC" })
      .format(new Date(Date.UTC(2024, 0, index + 1))),
  );
  const todayKey = toLocalDateKey(new Date());
  const sourceKeys: EventSource[] = ["transaction", "recurring", "installment"];

  const changeMonth = (amount: number) => {
    setVisibleMonth((current) =>
      new Date(Date.UTC(current.getUTCFullYear(), current.getUTCMonth() + amount, 1)),
    );
  };

  const toggleSource = (source: EventSource) => {
    setEnabledSources((current) => ({ ...current, [source]: !current[source] }));
  };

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
          <main className="flex-1 w-full min-w-0 p-4 sm:p-6 md:p-8 max-w-350">
            <header className="mb-7">
              <h1 className="text-3xl sm:text-4xl font-bold mb-2 flex items-center gap-3">
                <CalendarDays className="h-8 w-8 text-purple-300" />
                {t("calendarPage.title")}
              </h1>
              <p className="text-gray-400">{t("calendarPage.subtitle")}</p>
            </header>

            <section className="grid gap-4 sm:grid-cols-3 mb-6" aria-label={t("calendarPage.summary")}>
              <div className="rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-5">
                <p className="text-sm text-gray-400">{t("calendarPage.eventsCount")}</p>
                <p className="mt-2 text-2xl font-semibold">{monthEvents.length}</p>
              </div>
              <div className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-4 sm:p-5">
                <p className="text-sm text-gray-400">{t("calendarPage.revenueTotal")}</p>
                <p className="mt-2 text-xl font-semibold text-emerald-300">{formatCurrency(revenueTotal)}</p>
              </div>
              <div className="rounded-2xl border border-rose-500/20 bg-rose-500/5 p-4 sm:p-5">
                <p className="text-sm text-gray-400">{t("calendarPage.expenseTotal")}</p>
                <p className="mt-2 text-xl font-semibold text-rose-300">{formatCurrency(expenseTotal)}</p>
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-white/[0.04] p-3 sm:p-5">
              <div className="mb-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="min-w-0 text-lg font-semibold capitalize sm:text-xl">{monthTitle}</h2>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      onClick={() => changeMonth(-1)}
                      aria-label={t("calendarPage.previousMonth")}
                      className="rounded-lg p-2 text-gray-300 hover:bg-white/10 hover:text-white"
                    >
                      <ChevronLeft className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleMonth(new Date(Date.UTC(new Date().getFullYear(), new Date().getMonth(), 1)))}
                      className="rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-gray-300 hover:bg-white/10 hover:text-white"
                    >
                      {t("calendarPage.today")}
                    </button>
                    <button
                      type="button"
                      onClick={() => changeMonth(1)}
                      aria-label={t("calendarPage.nextMonth")}
                      className="rounded-lg p-2 text-gray-300 hover:bg-white/10 hover:text-white"
                    >
                      <ChevronRight className="h-5 w-5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {sourceKeys.map((source) => {
                    const Icon = sourceIcon[source];
                    const selected = enabledSources[source];
                    return (
                      <button
                        key={source}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => toggleSource(source)}
                        className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors ${
                          selected
                            ? "border-white/20 bg-white/10 text-white"
                            : "border-white/5 bg-transparent text-gray-500"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5" />
                        {t(`calendarPage.sources.${source}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-7 border-l border-t border-white/10">
                {weekdays.map((weekday, index) => (
                  <div
                    key={`${weekday}-${index}`}
                    className="border-b border-r border-white/10 bg-white/[0.03] py-2 text-center text-[10px] font-semibold uppercase text-gray-400 sm:py-3 sm:text-xs"
                  >
                    {weekday}
                  </div>
                ))}
                {grid.cells.map((cell) => {
                  const dayEvents = eventsByDate.get(cell.dateKey) ?? [];
                  const dayLabel = new Intl.DateTimeFormat(locale, {
                    dateStyle: "full",
                    timeZone: "UTC",
                  }).format(cell.date);

                  return (
                    <div
                      key={cell.dateKey}
                      aria-label={dayLabel}
                      className={`min-h-24 border-b border-r border-white/10 p-1.5 sm:min-h-32 sm:p-2 ${
                        cell.inMonth ? "bg-transparent" : "bg-black/10"
                      }`}
                    >
                      <div className="mb-1.5 flex justify-end">
                        <span className={`flex h-6 w-6 items-center justify-center rounded-full text-xs ${
                          cell.dateKey === todayKey
                            ? `${theme.activeBg} font-bold text-white`
                            : cell.inMonth ? "text-gray-300" : "text-gray-600"
                        }`}>
                          {cell.date.getUTCDate()}
                        </span>
                      </div>
                      <div className="space-y-1">
                        {dayEvents.slice(0, 3).map((event) => {
                          const Icon = sourceIcon[event.source];
                          const destination = event.source === "installment" ? "/debts" : "/transactions";
                          const colorClass = event.transactionType === "revenue"
                            ? "border-emerald-400/40 bg-emerald-500/10 text-emerald-100"
                            : event.status === "scheduled"
                              ? "border-sky-400/40 bg-sky-500/10 text-sky-100"
                              : event.source === "installment"
                                ? "border-amber-400/40 bg-amber-500/10 text-amber-100"
                                : "border-rose-400/40 bg-rose-500/10 text-rose-100";

                          return (
                            <Link
                              key={event.id}
                              to={destination}
                              title={`${event.title} · ${t(`calendarPage.statuses.${event.status}`)} · ${formatCurrency(event.amount)}`}
                              className={`block truncate rounded-md border-l-2 px-1.5 py-1 text-[9px] leading-tight sm:px-2 sm:text-[11px] ${colorClass}`}
                              style={{ borderLeftColor: event.color }}
                            >
                              <span className="flex items-center gap-1">
                                <Icon className="h-3 w-3 shrink-0" />
                                <span className="truncate">{event.title}</span>
                              </span>
                              <span className="block truncate pl-4 opacity-80">{formatCurrency(event.amount)}</span>
                            </Link>
                          );
                        })}
                        {dayEvents.length > 3 && (
                          <p className="px-1 text-[9px] text-gray-400 sm:px-2 sm:text-[10px]">
                            {t("calendarPage.moreEvents", { count: dayEvents.length - 3 })}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {loading && (
                <p role="status" className="mt-3 text-center text-xs text-gray-400">
                  {t("calendarPage.loading")}
                </p>
              )}
              {!loading && monthEvents.length === 0 && (
                <p className="mt-4 text-center text-sm text-gray-400">{t("calendarPage.empty")}</p>
              )}
            </section>
          </main>
        </div>
      </div>
    </div>
  );
};

export default FinancialCalendar;

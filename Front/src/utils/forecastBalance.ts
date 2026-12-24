export type ForecastFrequency = "daily" | "weekly" | "monthly" | "yearly";
export type ForecastTransactionType = "expense" | "revenue";

export interface ForecastTransaction {
  date: string;
  amount: number | string;
  type: ForecastTransactionType;
  status: boolean;
  recurringRuleId?: string | null;
}

export interface ForecastRecurringTransaction {
  amount: number | string;
  type: ForecastTransactionType;
  frequency: ForecastFrequency;
  nextRunAt: string;
  anchorDay: number;
  anchorMonth: number;
  endAt: string | null;
  active: boolean;
}

export interface BalanceForecastPoint {
  date: string;
  balance: number;
}

export interface BalanceForecast {
  currentBalance: number;
  projectedBalance: number;
  points: BalanceForecastPoint[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const HISTORY_MONTHS = 3;
const MAX_OCCURRENCES_PER_RULE = 10_000;

const toUtcDay = (value: string | Date): Date | null => {
  const datePart = value instanceof Date ? value.toISOString().slice(0, 10) : value.slice(0, 10);
  const match = datePart.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;

  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (date.toISOString().slice(0, 10) !== datePart) return null;
  return date;
};

const signedAmount = (type: ForecastTransactionType, amount: number | string) => {
  const value = Number(amount);
  if (!Number.isFinite(value)) return 0;
  return type === "revenue" ? value : -value;
};

const nextOccurrence = (
  date: Date,
  frequency: ForecastFrequency,
  anchorDay: number,
  anchorMonth: number,
) => {
  const next = new Date(date);

  if (frequency === "daily") {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (frequency === "weekly") {
    next.setUTCDate(next.getUTCDate() + 7);
  } else {
    const year = next.getUTCFullYear() + (frequency === "yearly" ? 1 : 0);
    const month = frequency === "yearly" ? anchorMonth : next.getUTCMonth() + 1;
    const monthEnd = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    next.setUTCFullYear(year, month, Math.min(anchorDay, monthEnd));
  }

  return next;
};

export function forecastBalance(
  transactions: ForecastTransaction[],
  recurringTransactions: ForecastRecurringTransaction[],
  days: 30 | 60 | 90,
  now = new Date(),
): BalanceForecast {
  const today = toUtcDay(now);
  if (!today) return { currentBalance: 0, projectedBalance: 0, points: [] };

  const startOfCurrentMonth = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), 1));
  const historyStart = new Date(Date.UTC(
    startOfCurrentMonth.getUTCFullYear(),
    startOfCurrentMonth.getUTCMonth() - HISTORY_MONTHS,
    1,
  ));
  const forecastStart = new Date(today.getTime() + DAY_MS);
  const forecastEnd = new Date(today.getTime() + days * DAY_MS);

  let currentBalance = 0;
  let historicalRevenue = 0;
  let historicalExpenses = 0;
  const plannedAmounts = new Map<string, number>();

  for (const transaction of transactions) {
    const date = toUtcDay(transaction.date);
    if (!date) continue;

    if (transaction.status && date <= today) {
      currentBalance += signedAmount(transaction.type, transaction.amount);
    }

    if (
      transaction.status &&
      !transaction.recurringRuleId &&
      date >= historyStart &&
      date < startOfCurrentMonth
    ) {
      const amount = Number(transaction.amount);
      if (!Number.isFinite(amount)) continue;
      if (transaction.type === "revenue") historicalRevenue += amount;
      if (transaction.type === "expense") historicalExpenses += amount;
    }

    if (date > today && date <= forecastEnd && !transaction.recurringRuleId) {
      const key = date.toISOString().slice(0, 10);
      plannedAmounts.set(
        key,
        (plannedAmounts.get(key) ?? 0) + signedAmount(transaction.type, transaction.amount),
      );
    }
  }

  const averageMonthlyRevenue = historicalRevenue / HISTORY_MONTHS;
  const averageMonthlyExpenses = historicalExpenses / HISTORY_MONTHS;

  for (const recurring of recurringTransactions) {
    if (!recurring.active) continue;

    let occurrence = toUtcDay(recurring.nextRunAt);
    const endAt = recurring.endAt ? toUtcDay(recurring.endAt) : null;
    if (!occurrence) continue;

    let iterations = 0;
    while (occurrence <= today && iterations < MAX_OCCURRENCES_PER_RULE) {
      occurrence = nextOccurrence(
        occurrence,
        recurring.frequency,
        recurring.anchorDay,
        recurring.anchorMonth,
      );
      iterations += 1;
    }

    while (occurrence <= forecastEnd && iterations < MAX_OCCURRENCES_PER_RULE) {
      if (occurrence >= forecastStart && (!endAt || occurrence <= endAt)) {
        const key = occurrence.toISOString().slice(0, 10);
        plannedAmounts.set(
          key,
          (plannedAmounts.get(key) ?? 0) + signedAmount(recurring.type, recurring.amount),
        );
      }

      occurrence = nextOccurrence(
        occurrence,
        recurring.frequency,
        recurring.anchorDay,
        recurring.anchorMonth,
      );
      iterations += 1;
    }
  }

  const points: BalanceForecastPoint[] = [{
    date: today.toISOString().slice(0, 10),
    balance: currentBalance,
  }];
  let balance = currentBalance;

  for (let timestamp = forecastStart.getTime(); timestamp <= forecastEnd.getTime(); timestamp += DAY_MS) {
    const date = new Date(timestamp);
    const daysInMonth = new Date(
      Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0),
    ).getUTCDate();
    const estimatedDailyNet = (averageMonthlyRevenue - averageMonthlyExpenses) / daysInMonth;
    const dateKey = date.toISOString().slice(0, 10);
    balance += estimatedDailyNet + (plannedAmounts.get(dateKey) ?? 0);
    points.push({ date: dateKey, balance });
  }

  return {
    currentBalance,
    projectedBalance: balance,
    points,
  };
}

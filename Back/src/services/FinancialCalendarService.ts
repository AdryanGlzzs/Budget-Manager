import { Prisma } from "@prisma/client";
import { getNextOccurrenceDate } from "./RecurringTransactionScheduler";

type Frequency = "daily" | "weekly" | "monthly" | "yearly";

interface RecurringRule {
  id: string;
  name: string;
  category: string;
  amount: Prisma.Decimal | number | string;
  color: string;
  type: string;
  frequency: string;
  nextRunAt: Date;
  anchorDay: number;
  anchorMonth: number;
  endAt: Date | null;
}

function isFrequency(value: string): value is Frequency {
  return ["daily", "weekly", "monthly", "yearly"].includes(value);
}

function getFirstOccurrenceOnOrAfter(
  occurrence: Date,
  start: Date,
  frequency: Frequency,
  anchorDay: number,
  anchorMonth: number,
): Date {
  if (occurrence >= start) return occurrence;

  const first = new Date(occurrence);

  if (frequency === "daily" || frequency === "weekly") {
    const dayMilliseconds = 24 * 60 * 60 * 1000;
    const occurrenceDay = Date.UTC(
      occurrence.getUTCFullYear(),
      occurrence.getUTCMonth(),
      occurrence.getUTCDate(),
    );
    const startDay = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
    const interval = frequency === "daily" ? 1 : 7;
    const steps = Math.ceil((startDay - occurrenceDay) / (dayMilliseconds * interval));
    first.setUTCDate(first.getUTCDate() + steps * interval);
    return first;
  }

  if (frequency === "monthly") {
    const monthDifference =
      (start.getUTCFullYear() - occurrence.getUTCFullYear()) * 12 +
      start.getUTCMonth() -
      occurrence.getUTCMonth();
    first.setUTCDate(1);
    first.setUTCMonth(occurrence.getUTCMonth() + Math.max(0, monthDifference));
  } else {
    const yearDifference = Math.max(0, start.getUTCFullYear() - occurrence.getUTCFullYear());
    first.setUTCDate(1);
    first.setUTCFullYear(occurrence.getUTCFullYear() + yearDifference, anchorMonth, 1);
  }

  const monthEnd = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(anchorDay, monthEnd));
  if (first < start) {
    if (frequency === "monthly") {
      first.setUTCDate(1);
      first.setUTCMonth(first.getUTCMonth() + 1);
      const nextMonthEnd = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
      first.setUTCDate(Math.min(anchorDay, nextMonthEnd));
    } else {
      first.setUTCFullYear(first.getUTCFullYear() + 1);
      const nextYearMonthEnd = new Date(Date.UTC(first.getUTCFullYear(), anchorMonth + 1, 0)).getUTCDate();
      first.setUTCMonth(anchorMonth, Math.min(anchorDay, nextYearMonthEnd));
    }
  }

  return first;
}

export function getRecurringOccurrencesInRange(
  recurring: RecurringRule,
  start: Date,
  end: Date,
): Date[] {
  if (!isFrequency(recurring.frequency)) {
    throw new Error(`Frequência inválida na recorrência ${recurring.id}`);
  }

  const dates: Date[] = [];
  let occurrence = getFirstOccurrenceOnOrAfter(
    recurring.nextRunAt,
    start,
    recurring.frequency,
    recurring.anchorDay,
    recurring.anchorMonth,
  );

  while (occurrence < end && (!recurring.endAt || occurrence <= recurring.endAt)) {
    dates.push(new Date(occurrence));
    occurrence = getNextOccurrenceDate(
      occurrence,
      recurring.frequency,
      recurring.anchorDay,
      recurring.anchorMonth,
    );
  }

  return dates;
}

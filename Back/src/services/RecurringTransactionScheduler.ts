import { Prisma } from "@prisma/client";
import { prisma } from "../lib/prisma";
import { notifyTransactionCreated } from "./EmailNotificationService";

type Frequency = "daily" | "weekly" | "monthly" | "yearly";

function isFrequency(value: string): value is Frequency {
  return ["daily", "weekly", "monthly", "yearly"].includes(value);
}

export function getNextOccurrenceDate(
  date: Date,
  frequency: Frequency,
  anchorDay: number,
  anchorMonth: number,
): Date {
  const next = new Date(date);

  if (frequency === "daily") {
    next.setUTCDate(next.getUTCDate() + 1);
  } else if (frequency === "weekly") {
    next.setUTCDate(next.getUTCDate() + 7);
  } else {
    const targetYear = next.getUTCFullYear() + (frequency === "yearly" ? 1 : 0);
    const targetMonth = frequency === "yearly" ? anchorMonth : next.getUTCMonth() + 1;
    const lastDayOfMonth = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
    next.setUTCFullYear(targetYear, targetMonth, Math.min(anchorDay, lastDayOfMonth));
  }

  return next;
}

async function processRecurringTransaction(
  recurring: {
    id: string;
    tenantId: string;
    name: string;
    category: string;
    amount: Prisma.Decimal;
    color: string;
    type: string;
    frequency: string;
    nextRunAt: Date;
    anchorDay: number;
    anchorMonth: number;
    endAt: Date | null;
  },
  now: Date,
) {
  let occurrenceDate = recurring.nextRunAt;

  while (occurrenceDate <= now) {
    if (!isFrequency(recurring.frequency)) {
      throw new Error(`Frequência inválida na recorrência ${recurring.id}`);
    }

    const nextRunAt = getNextOccurrenceDate(
      occurrenceDate,
      recurring.frequency,
      recurring.anchorDay,
      recurring.anchorMonth,
    );
    const remainsActive = !recurring.endAt || nextRunAt <= recurring.endAt;

    const createdTransaction = await prisma.$transaction(async (transaction) => {
      const claimed = await transaction.recurringTransaction.updateMany({
        where: { id: recurring.id, active: true, nextRunAt: occurrenceDate },
        data: { nextRunAt, active: remainsActive },
      });

      if (claimed.count === 0) return null;

      return transaction.transaction.create({
        data: {
          name: recurring.name,
          category: recurring.category,
          date: occurrenceDate,
          amount: recurring.amount,
          color: recurring.color,
          type: recurring.type,
          status: true,
          tenantId: recurring.tenantId,
          recurringRuleId: recurring.id,
          recurrenceDate: occurrenceDate,
        },
      });

    });

    if (!createdTransaction) return;
    await notifyTransactionCreated(recurring.tenantId, createdTransaction);
    occurrenceDate = nextRunAt;
  }
}

export async function processDueRecurringTransactions(now = new Date()) {
  const dueTransactions = await prisma.recurringTransaction.findMany({
    where: { active: true, nextRunAt: { lte: now } },
  });

  for (const recurring of dueTransactions) {
    try {
      await processRecurringTransaction(recurring, now);
    } catch (error) {
      console.error(`Erro ao processar recorrência ${recurring.id}:`, error);
    }
  }
}

export function startRecurringTransactionScheduler() {
  const run = () => {
    void processDueRecurringTransactions().catch((error) => {
      console.error("Erro ao executar o agendador de transações recorrentes:", error);
    });
  };

  run();
  return setInterval(run, 60_000);
}

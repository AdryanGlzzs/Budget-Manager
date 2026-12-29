import { Request, Response } from "express";
import z from "zod";
import { getRecurringOccurrencesInRange } from "../services/FinancialCalendarService";

const calendarRangeSchema = z.object({
  start: z.iso.date(),
  end: z.iso.date(),
}).superRefine(({ start, end }, context) => {
  const startDate = new Date(`${start}T00:00:00.000Z`);
  const endDate = new Date(`${end}T00:00:00.000Z`);
  const rangeInDays = (endDate.getTime() - startDate.getTime()) / (24 * 60 * 60 * 1000);

  if (rangeInDays <= 0 || rangeInDays > 62) {
    context.addIssue({
      code: "custom",
      path: ["end"],
      message: "O intervalo deve ter entre 1 e 62 dias",
    });
  }
});

type CalendarEvent = {
  id: string;
  title: string;
  date: string;
  amount: number;
  transactionType: "expense" | "revenue";
  category: string;
  source: "transaction" | "recurring" | "installment";
  status: "completed" | "pending" | "scheduled";
  color: string;
};

const dateOnly = (date: Date) => date.toISOString().slice(0, 10);

export class FinancialCalendarController {
  static async getEvents(req: Request, res: Response) {
    const result = calendarRangeSchema.safeParse(req.query);
    if (!result.success) {
      return res.status(400).json({
        message: "Intervalo do calendário inválido",
        errors: result.error.issues,
      });
    }

    const startDate = new Date(`${result.data.start}T00:00:00.000Z`);
    const endDate = new Date(`${result.data.end}T00:00:00.000Z`);

    try {
      const [transactions, recurringRules, debts] = await Promise.all([
        req.prisma.transaction.findMany({
          where: { date: { gte: startDate, lt: endDate } },
          select: {
            id: true,
            name: true,
            category: true,
            date: true,
            amount: true,
            color: true,
            type: true,
            status: true,
            recurringRuleId: true,
            recurrenceDate: true,
          },
        }),
        req.prisma.recurringTransaction.findMany({
          where: {
            active: true,
            nextRunAt: { lt: endDate },
            OR: [{ endAt: null }, { endAt: { gte: startDate } }],
          },
        }),
        req.prisma.debt.findMany({
          where: { status: "active" },
          select: {
            id: true,
            name: true,
            installments: {
              where: {
                status: "pending",
                dueDate: { gte: startDate, lt: endDate },
              },
              select: {
                id: true,
                installmentNumber: true,
                dueDate: true,
                amount: true,
              },
            },
          },
        }),
      ]);

      const events: CalendarEvent[] = transactions.map((transaction) => ({
        id: `transaction:${transaction.id}`,
        title: transaction.name,
        date: dateOnly(transaction.date),
        amount: Number(transaction.amount),
        transactionType: transaction.type === "revenue" ? "revenue" : "expense",
        category: transaction.category,
        source: "transaction",
        status: transaction.status ? "completed" : "pending",
        color: transaction.color,
      }));

      const existingRecurringDates = new Set(
        transactions
          .filter((transaction) => transaction.recurringRuleId && transaction.recurrenceDate)
          .map((transaction) => `${transaction.recurringRuleId}:${dateOnly(transaction.recurrenceDate!)}`),
      );

      for (const recurring of recurringRules) {
        const occurrences = getRecurringOccurrencesInRange(
          recurring,
          startDate,
          endDate,
        );

        for (const occurrence of occurrences) {
          const date = dateOnly(occurrence);
          if (existingRecurringDates.has(`${recurring.id}:${date}`)) continue;

          events.push({
            id: `recurring:${recurring.id}:${date}`,
            title: recurring.name,
            date,
            amount: Number(recurring.amount),
            transactionType: recurring.type === "revenue" ? "revenue" : "expense",
            category: recurring.category,
            source: "recurring",
            status: "scheduled",
            color: recurring.color,
          });
        }
      }

      for (const debt of debts) {
        for (const installment of debt.installments) {
          events.push({
            id: `installment:${installment.id}`,
            title: `${debt.name} · Parcela ${installment.installmentNumber}`,
            date: dateOnly(installment.dueDate),
            amount: Number(installment.amount),
            transactionType: "expense",
            category: "Dívidas",
            source: "installment",
            status: "pending",
            color: "#EF4444",
          });
        }
      }

      events.sort((left, right) =>
        left.date.localeCompare(right.date) || left.title.localeCompare(right.title),
      );

      return res.status(200).json({ data: events });
    } catch (error) {
      console.error("Erro ao consultar calendário financeiro:", error);
      return res.status(500).json({ message: "Erro ao consultar calendário financeiro" });
    }
  }
}

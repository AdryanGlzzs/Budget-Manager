import { Request, Response } from "express";
import { notifyTransactionsCreated } from "../services/EmailNotificationService";

export class ImportTransactionsController {
  static async import(req: Request, res: Response) {
    try {
      const { transactions } = req.body as {
        transactions: Array<{
          name: string;
          category: string;
          date: string;
          amount: number;
          type: "expense" | "revenue";
          color?: string;
          status: boolean;
        }>;
      };

      const createdTransactions = await req.prisma.transaction.createManyAndReturn({
        data: transactions.map((transaction) => ({
          ...transaction,
          color: transaction.color || (transaction.type === "revenue" ? "#22C55E" : "#EF4444"),
          date: new Date(`${transaction.date}T12:00:00.000Z`),
          tenantId: req.tenantId!,
        })),
      });

      await notifyTransactionsCreated(req.tenantId!, createdTransactions);

      return res.status(201).json({
        message: "Transações importadas com sucesso",
        importedCount: createdTransactions.length,
      });
    } catch (error) {
      console.error("Erro ao importar transações:", error);
      return res.status(500).json({ message: "Erro ao importar transações" });
    }
  }
}

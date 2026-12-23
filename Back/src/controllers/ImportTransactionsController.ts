import { Request, Response } from "express";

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

      const result = await req.prisma.transaction.createMany({
        data: transactions.map((transaction) => ({
          ...transaction,
          color: transaction.color || (transaction.type === "revenue" ? "#22C55E" : "#EF4444"),
          date: new Date(`${transaction.date}T12:00:00.000Z`),
          tenantId: req.tenantId!,
        })),
      });

      return res.status(201).json({
        message: "Transações importadas com sucesso",
        importedCount: result.count,
      });
    } catch (error) {
      console.error("Erro ao importar transações:", error);
      return res.status(500).json({ message: "Erro ao importar transações" });
    }
  }
}

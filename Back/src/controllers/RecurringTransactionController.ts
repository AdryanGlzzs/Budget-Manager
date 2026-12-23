import { Request, Response } from "express";

export class RecurringTransactionController {
  static async list(req: Request, res: Response) {
    try {
      const recurringTransactions = await req.prisma.recurringTransaction.findMany({
        orderBy: [{ active: "desc" }, { nextRunAt: "asc" }],
      });

      return res.status(200).json({ data: recurringTransactions });
    } catch (error) {
      console.error("Erro ao listar transações recorrentes:", error);
      return res.status(500).json({ message: "Erro ao listar transações recorrentes" });
    }
  }

  static async create(req: Request, res: Response) {
    try {
      const { name, category, amount, color, type, frequency, startDate, endDate } = req.body;
      const startAt = new Date(`${startDate}T12:00:00.000Z`);

      const recurringTransaction = await req.prisma.recurringTransaction.create({
        data: {
          name,
          category,
          amount,
          color,
          type,
          frequency,
          nextRunAt: startAt,
          anchorDay: startAt.getUTCDate(),
          anchorMonth: startAt.getUTCMonth(),
          endAt: endDate ? new Date(`${endDate}T12:00:00.000Z`) : null,
          tenantId: req.tenantId!,
        },
      });

      return res.status(201).json({ data: recurringTransaction });
    } catch (error) {
      console.error("Erro ao criar transação recorrente:", error);
      return res.status(500).json({ message: "Erro ao criar transação recorrente" });
    }
  }

  static async updateStatus(req: Request, res: Response) {
    try {
      const id = req.params.id;
      if (typeof id !== "string") {
        return res.status(400).json({ message: "ID de recorrência inválido" });
      }

      const result = await req.prisma.recurringTransaction.updateMany({
        where: { id },
        data: { active: req.body.active },
      });

      if (result.count === 0) {
        return res.status(404).json({ message: "Transação recorrente não encontrada" });
      }

      return res.status(200).json({ message: "Status da recorrência atualizado" });
    } catch (error) {
      console.error("Erro ao atualizar transação recorrente:", error);
      return res.status(500).json({ message: "Erro ao atualizar transação recorrente" });
    }
  }

  static async remove(req: Request, res: Response) {
    try {
      const id = req.params.id;
      if (typeof id !== "string") {
        return res.status(400).json({ message: "ID de recorrência inválido" });
      }

      const result = await req.prisma.recurringTransaction.deleteMany({
        where: { id },
      });

      if (result.count === 0) {
        return res.status(404).json({ message: "Transação recorrente não encontrada" });
      }

      return res.status(200).json({ message: "Transação recorrente removida" });
    } catch (error) {
      console.error("Erro ao remover transação recorrente:", error);
      return res.status(500).json({ message: "Erro ao remover transação recorrente" });
    }
  }
}

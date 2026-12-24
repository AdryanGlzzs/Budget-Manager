import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { notifyTransactionCreated } from "../services/EmailNotificationService";
import { calculateDebtSchedule } from "../services/DebtSchedule";

export class DebtController {
  static async list(req: Request, res: Response) {
    try {
      const debts = await req.prisma.debt.findMany({
        include: {
          installments: { orderBy: { installmentNumber: "asc" } },
        },
        orderBy: { createdAt: "desc" },
      });

      return res.status(200).json({ data: debts });
    } catch (error) {
      console.error("Erro ao listar dívidas:", error);
      return res.status(500).json({ message: "Erro ao listar dívidas" });
    }
  }

  static async create(req: Request, res: Response) {
    try {
      const {
        name,
        creditor,
        principal,
        monthlyInterestRate,
        installmentCount,
        firstDueDate,
      } = req.body;
      const startDate = new Date(`${firstDueDate}T12:00:00.000Z`);
      const schedule = calculateDebtSchedule(
        principal,
        monthlyInterestRate,
        installmentCount,
        startDate,
      );

      const debt = await req.prisma.debt.create({
        data: {
          name,
          creditor,
          principal,
          monthlyInterestRate,
          installmentCount,
          installmentAmount: schedule.installmentAmount,
          totalAmount: schedule.totalAmount,
          remainingAmount: schedule.totalAmount,
          tenantId: req.tenantId!,
          installments: {
            create: schedule.installments,
          },
        },
        include: {
          installments: { orderBy: { installmentNumber: "asc" } },
        },
      });

      return res.status(201).json({ data: debt });
    } catch (error) {
      console.error("Erro ao criar dívida:", error);
      return res.status(500).json({ message: "Erro ao criar dívida" });
    }
  }

  static async payInstallment(req: Request, res: Response) {
    const debtId = req.params.debtId;
    const installmentId = req.params.installmentId;
    if (typeof debtId !== "string" || typeof installmentId !== "string") {
      return res.status(400).json({ message: "Identificador de parcela inválido" });
    }

    try {
      const paymentResult = await prisma.$transaction(async (transaction) => {
        const installment = await transaction.debtInstallment.findFirst({
          where: {
            id: installmentId,
            debtId,
            debt: { tenantId: req.tenantId!, status: "active" },
          },
          include: { debt: true },
        });

        if (!installment) return { kind: "not-found" as const };
        if (installment.status !== "pending") return { kind: "already-paid" as const };

        const paidAt = new Date();
        const claimed = await transaction.debtInstallment.updateMany({
          where: { id: installment.id, status: "pending" },
          data: { status: "paid", paidAt },
        });
        if (claimed.count === 0) return { kind: "already-paid" as const };

        const expense = await transaction.transaction.create({
          data: {
            name: `${installment.debt.name} - Parcela ${installment.installmentNumber}/${installment.debt.installmentCount}`,
            category: "Dívidas",
            date: paidAt,
            amount: installment.amount,
            color: "#EF4444",
            type: "expense",
            status: true,
            tenantId: req.tenantId!,
          },
        });

        await transaction.debt.updateMany({
          where: { id: debtId, tenantId: req.tenantId! },
          data: { remainingAmount: { decrement: installment.amount } },
        });

        const pendingInstallments = await transaction.debtInstallment.count({
          where: { debtId, status: "pending" },
        });
        if (pendingInstallments === 0) {
          await transaction.debt.updateMany({
            where: { id: debtId, tenantId: req.tenantId! },
            data: { status: "paid", remainingAmount: 0 },
          });
        }

        return { kind: "paid" as const, expense, installment };
      });

      if (paymentResult.kind === "not-found") {
        return res.status(404).json({ message: "Dívida ou parcela não encontrada" });
      }
      if (paymentResult.kind === "already-paid") {
        return res.status(409).json({ message: "Esta parcela já foi paga" });
      }

      await notifyTransactionCreated(req.tenantId!, paymentResult.expense);
      return res.status(200).json({
        message: "Parcela paga e despesa registrada",
        data: paymentResult.installment,
      });
    } catch (error) {
      console.error("Erro ao pagar parcela:", error);
      return res.status(500).json({ message: "Erro ao pagar parcela" });
    }
  }

  static async remove(req: Request, res: Response) {
    const id = req.params.id;
    if (typeof id !== "string") {
      return res.status(400).json({ message: "Identificador de dívida inválido" });
    }

    try {
      const result = await req.prisma.debt.deleteMany({
        where: { id },
      });
      if (result.count === 0) {
        return res.status(404).json({ message: "Dívida não encontrada" });
      }

      return res.status(200).json({ message: "Dívida removida" });
    } catch (error) {
      console.error("Erro ao remover dívida:", error);
      return res.status(500).json({ message: "Erro ao remover dívida" });
    }
  }
}

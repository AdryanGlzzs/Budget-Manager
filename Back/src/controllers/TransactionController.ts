import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { notifyTransactionCreated } from "../services/EmailNotificationService";

export class TransactionController {

    static async HandleUpdateTransaction(req: Request, res: Response) {
        const { id } = req.params
        if (typeof id !== "string") {
            return res.status(400).json({ message: "ID inválido." })
        }

        try {
            const { name, category, date, amount, color, type, status } = req.body

            const updated = await req.prisma.transaction.updateMany({
                where: { id },
                data: {
                    name,
                    category,
                    date: new Date(date),
                    amount,
                    color,
                    type,
                    status,
                },
            })

            if (updated.count === 0) {
                return res.status(404).json({ message: "Transação não encontrada" })
            }

            const transaction = await req.prisma.transaction.findFirst({
                where: { id },
            })

            if (!transaction) {
                return res.status(404).json({ message: "Transação não encontrada" })
            }

            if (transaction.status) {
                await notifyTransactionCreated(req.tenantId!, transaction)
            }

            return res.status(200).json({
                message: "Transação atualizada com sucesso",
                data: transaction,
            })
        } catch (error) {
            console.error("Erro ao atualizar transação:", error)
            return res.status(500).json({
                message: "Erro interno do servidor ao atualizar transação",
                error: error instanceof Error ? error.message : String(error),
            })
        }
    }

    static async HandleSaveTransaction(req: Request, res: Response) {
        try {
            const { name, category, date, amount, color, type, status } = req.body;


            const transaction = await req.prisma.transaction.create({
                data: {
                    name,
                    category,
                    date: new Date(date),
                    amount,
                    color,
                    type,
                    status,
                    tenantId: req.tenantId!
                }
            });

            await notifyTransactionCreated(req.tenantId!, transaction);

            return res.status(201).json({
                message: "Transação criada com sucesso",
                data: transaction
            });
        } catch (error) {
            console.error("Erro ao salvar transação:", error);
            return res.status(500).json({
                message: "Erro interno do servidor ao salvar transação",
                error: error instanceof Error ? error.message : String(error)
            });
        }
    }

    static async HandleDeleteTransaction(req: Request, res: Response) {
        const { id } = req.params


        try {

            if (Array.isArray(id)) {
                return res.status(400).json({
                    message: "ID inválido."
                });
            }

            const remove = await req.prisma.transaction.delete({
                where: {
                    id,
                }
            })

            res.status(200).json({
                message: "Transação deletada com sucesso",
                data: remove
            })
        } catch (error) {

            return res.status(404).json({
                error: error
            })
        }
    }

    static async getTransaction(req: Request, res: Response) {

        const { type } = req.query

        try {
            const response = await req.prisma.transaction.findMany({
                where: {
                    ...(type && { type: String(type).toUpperCase() })
                },

                orderBy: {
                    createdAt: 'desc'
                }
            })

            return res.status(200).json({
                message: "Transações encontradas com sucesso",
                data: response
            })

        } catch (error) {
            res.status(400).json({
                message: "Error",
                data: error
            })
        }
    }
}
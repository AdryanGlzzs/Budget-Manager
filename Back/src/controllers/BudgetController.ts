import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import { notifyBudgetThresholdCrossed } from "../services/EmailNotificationService";

export class BudgetController {
    static async CreateBudget(req: Request, res: Response) {
        const { name, color, spent, limit, description, period } = req.body

        try {

            const createBudget = await req.prisma.budget.create({
                data: {
                    name,
                    color,
                    spent,
                    limit,
                    description,
                    period,
                    tenantId: req.tenantId!
                }
            })

            await notifyBudgetThresholdCrossed(req.tenantId!, createBudget, 0);

            res.status(201).json({
                message: "Orçamento criado com Sucesso",
                budget: createBudget
            })

        } catch (error) {
            res.status(404).json({
                message: "Orçamento criado com Sucesso",
                error: error
            })

        }

    }

    static async DeleteBudget(req: Request, res: Response) {

        const id = String(req.params.id);

        try {
            const deleteBudget = await req.prisma.budget.delete({
                where: {
                    id
                }
            });

            return res.status(200).json({
                message: "Orçamento deletado com sucesso",
                budget: deleteBudget
            });

        } catch (error) {
            console.error(error);

            return res.status(500).json({
                message: "Erro ao deletar orçamento"
            });
        }
    }

    static async EditBudget(req: Request, res: Response) {
        const id = req.params.id || req.body.id;
        const { name, color, spent, limit, description, period } = req.body;

        if (!id) {
            return res.status(400).json({ error: 'O ID do orçamento é obrigatório.' });
        }

        try {
            const previousBudget = await req.prisma.budget.findFirst({
                where: { id: String(id) },
                select: { spent: true },
            });

            const editBudget = await req.prisma.budget.update({
                where: {
                    id: String(id)
                },
                data: {
                    name,
                    color,
                    spent,
                    limit,
                    description,
                    period
                }
            })

            if (previousBudget) {
                await notifyBudgetThresholdCrossed(
                    req.tenantId!,
                    editBudget,
                    Number(previousBudget.spent),
                );
            }

            return res.status(200).json({
                message: 'Orçamento atualizado com sucesso!',
                budget: editBudget,
            });
        } catch (error: any) {
            if (error.code === 'P2025') {
                return res.status(404).json({ error: 'Orçamento não encontrado.' });
            }

            console.error('Erro ao editar orçamento:', error);
            return res.status(500).json({ error: 'Erro interno ao atualizar o orçamento.' });
        }
    }

    static async getBudgets(req: Request, res: Response) {
        try {
            const response = await req.prisma.budget.findMany()
            
            res.status(200).json({
                message: "Dados Puxados",
                data: response
            })
        } catch (error) {
            console.error("Erro ao buscar os orçamentos",error)
            res.status(500).json({
                message: "Erro ao carregar os orçamentos",
                error
            })
        }
    }
}
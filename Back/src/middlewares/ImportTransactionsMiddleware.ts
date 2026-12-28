import { Request, Response, NextFunction } from "express";
import z from "zod";

const importedTransactionSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(60),
  date: z.iso.date(),
  amount: z.coerce.number().positive(),
  type: z.enum(["expense", "revenue"]),
  color: z.string().trim().max(20).optional(),
  status: z.boolean().default(true),
  importKey: z.string().trim().min(1).max(500).optional(),
});

const importTransactionsSchema = z.object({
  transactions: z.array(importedTransactionSchema).min(1).max(500),
}).superRefine(({ transactions }, context) => {
  const hasImportKeys = transactions.some((transaction) => transaction.importKey);
  if (hasImportKeys && transactions.some((transaction) => !transaction.importKey)) {
    context.addIssue({
      code: "custom",
      path: ["transactions"],
      message: "As chaves de importação devem ser fornecidas para todas as transações ou para nenhuma",
    });
  }
});

export const ImportTransactionsMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const result = importTransactionsSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "Dados inválidos para importação",
      errors: result.error.issues,
    });
  }

  req.body = result.data;
  next();
};

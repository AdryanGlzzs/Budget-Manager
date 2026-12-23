import { Request, Response, NextFunction } from "express";
import z from "zod";

const createRecurringTransactionSchema = z.object({
  name: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(60),
  amount: z.coerce.number().positive(),
  color: z.string().trim().min(1).max(20),
  type: z.enum(["expense", "revenue"]),
  frequency: z.enum(["daily", "weekly", "monthly", "yearly"]),
  startDate: z.iso.date(),
  endDate: z.iso.date().optional().or(z.literal("")),
}).refine(
  (value) => !value.endDate || value.endDate >= value.startDate,
  { message: "A data final deve ser igual ou posterior à data inicial", path: ["endDate"] },
);

const updateRecurringTransactionSchema = z.object({
  active: z.boolean(),
});

export const CreateRecurringTransactionMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const result = createRecurringTransactionSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "Dados inválidos para a transação recorrente",
      errors: result.error.issues,
    });
  }

  req.body = result.data;
  next();
};

export const UpdateRecurringTransactionMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const result = updateRecurringTransactionSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "Informe se a recorrência deve ficar ativa",
      errors: result.error.issues,
    });
  }

  req.body = result.data;
  next();
};

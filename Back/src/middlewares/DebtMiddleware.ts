import { Request, Response, NextFunction } from "express";
import z from "zod";

const createDebtSchema = z.object({
  name: z.string().trim().min(2).max(100),
  creditor: z.string().trim().min(1).max(100),
  principal: z.coerce.number().positive().max(10_000_000),
  monthlyInterestRate: z.coerce.number().min(0).max(20),
  installmentCount: z.coerce.number().int().min(1).max(360),
  firstDueDate: z.iso.date(),
});

export const CreateDebtMiddleware = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const result = createDebtSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      message: "Dados inválidos para criar a dívida",
      errors: result.error.issues,
    });
  }

  req.body = result.data;
  next();
};

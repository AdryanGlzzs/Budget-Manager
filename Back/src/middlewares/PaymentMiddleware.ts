import z from "zod";
import { NextFunction, Request, Response } from "express";

export const paymentSchema = z.object({
    payerFirstName: z.string().trim().min(2, "O nome deve ter pelo menos 2 caracteres"),
    payerLastName: z.string().trim().min(2, "O sobrenome deve ter pelo menos 2 caracteres"),
    email: z.string().trim().email("Insira um e-mail válido"),
    identificationType: z.string().trim().min(2, "Tipo de documento inválido"),
    identificationNumber: z.string().trim().min(11, "O documento deve ter pelo menos 11 dígitos").max(18, "Documento inválido"),
    planName: z.enum(["Free", "Pro", "Business"]),
    billingCycle: z.enum(["monthly", "yearly"]),
    recurring: z.boolean().default(true),
});

export const MarketPaidMiddleware = (req: Request, res: Response, next: NextFunction) => {
    const result = paymentSchema.safeParse(req.body);

    if (!result.success) {
        return res.status(400).json({
            message: "Dados de pagamento inválidos",
            errors: result.error.flatten().fieldErrors,
        });
    }

    req.body = result.data;
    return next();
}
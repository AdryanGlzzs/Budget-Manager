import { Response } from "express";
import { AuthenticatedRequest } from "../middlewares/AuthMiddleware";
import { prisma } from "../lib/prisma";
import { z } from "zod";
import { MARKETING_CONSENT_VERSION } from "../privacy/privacyConstants";

const notificationPreferencesSchema = z.object({
  transactions: z.boolean().optional(),
  budgetAlerts: z.boolean().optional(),
  savingsGoals: z.boolean().optional(),
  monthlyReports: z.boolean().optional(),
  marketing: z.boolean().optional(),
}).strict();

export class NotificationPreferenceController {
  static async getPreferences(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: "Usuário não autenticado." });
      }

      let preferences = await prisma.notificationPreference.findUnique({
        where: { userId },
      });

      if (!preferences) {
        preferences = await prisma.notificationPreference.create({
          data: {
            userId,
            transactions: true,
            budgetAlerts: true,
            savingsGoals: true,
            monthlyReports: false,
            marketing: false,
          },
        });
      }

      return res.status(200).json(preferences);
    } catch (error) {
      console.error("Erro ao buscar preferências de notificação:", error);
      return res.status(500).json({ message: "Erro interno do servidor." });
    }
  }

  static async updatePreferences(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({ message: "Usuário não autenticado." });
      }

      const parsed = notificationPreferencesSchema.safeParse(req.body);
      if (!parsed.success) {
        return res.status(400).json({
          message: "Preferências inválidas.",
          errors: parsed.error.flatten().fieldErrors,
        });
      }

      const {
        transactions,
        budgetAlerts,
        savingsGoals,
        monthlyReports,
        marketing,
      } = parsed.data;

      const updated = await prisma.$transaction(async (tx) => {
        const previous = await tx.notificationPreference.findUnique({ where: { userId } });
        const saved = await tx.notificationPreference.upsert({
          where: { userId },
          update: {
            ...(transactions !== undefined && { transactions }),
            ...(budgetAlerts !== undefined && { budgetAlerts }),
            ...(savingsGoals !== undefined && { savingsGoals }),
            ...(monthlyReports !== undefined && { monthlyReports }),
            ...(marketing !== undefined && { marketing }),
          },
          create: {
            userId,
            transactions: transactions ?? true,
            budgetAlerts: budgetAlerts ?? true,
            savingsGoals: savingsGoals ?? true,
            monthlyReports: monthlyReports ?? false,
            marketing: marketing ?? false,
          },
        });

        if (marketing !== undefined && (previous?.marketing ?? false) !== marketing) {
          await tx.privacyConsentEvent.create({
            data: {
              userId,
              purpose: "marketing_email",
              version: MARKETING_CONSENT_VERSION,
              granted: marketing,
            },
          });
        }

        return saved;
      });

      return res.status(200).json(updated);
    } catch (error) {
      console.error("Erro ao atualizar preferências de notificação:", error);
      return res.status(500).json({ message: "Erro interno do servidor." });
    }
  }
}

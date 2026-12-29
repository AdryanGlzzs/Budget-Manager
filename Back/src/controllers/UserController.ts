import { createUserSession } from './SessionController';
import { Request, Response } from "express";
import { prisma } from "../lib/prisma";
import bcrypt from "bcrypt";
import jwt, { verify } from "jsonwebtoken";
import { authAdmin } from "../firebase/firebase";
import { MercadoPagoConfig, PreApproval } from "mercadopago";
import { AuthenticatedRequest } from "../middlewares/AuthMiddleware";
import {
  MARKETING_CONSENT_VERSION,
  PRIVACY_POLICY_VERSION,
  TERMS_VERSION,
} from "../privacy/privacyConstants";

interface TokenPayload {
  id: string
}

function hasRequiredLegalAcknowledgements(body: Request["body"]) {
  return body?.termsAccepted === true && body?.privacyNoticeAcknowledged === true;
}

function createAccountData(name: string, email: string, password: string, marketingConsent: boolean) {
  return {
    name,
    email,
    password,
    tenant: {
      create: {
        name: `${name}'s Workspace`,
      },
    },
    notificationPreferences: {
      create: { marketing: marketingConsent },
    },
    privacyConsentEvents: {
      create: [
        { purpose: "terms", version: TERMS_VERSION, granted: true },
        { purpose: "privacy_notice", version: PRIVACY_POLICY_VERSION, granted: true },
        { purpose: "marketing_email", version: MARKETING_CONSENT_VERSION, granted: marketingConsent },
      ],
    },
  };
}

export class UserController {

  static async signup(req: Request, res: Response) {
    const { name, email, password, marketingConsent } = req.body;

    const existingUser = await prisma.user.findUnique({
      where: {
        email
      }
    });

    if (existingUser) {
      return res.status(409).json({
        message: "Usuário já registrado"
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: createAccountData(name, email, hashedPassword, marketingConsent === true),
    });

    const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_FALLBACK

    if (!secret) {
      return res.status(401).json({
        message: "Não autorizado"
      })
    }
    const token = jwt.sign(
      { sub: user.id, id: user.id, tenantId: user.tenantId }, secret, {
      expiresIn: '7d'
    }
    )
    const session = await createUserSession(user.id, token, req)
    res.cookie("token", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    })

    return res.status(201).json({
      message: "Cliente cadastrado com sucesso",
      user: {
        id: user.id,
        name: user.name,
        email: user.email
      },
      sessionId: session.id,
      token
    });
  }


  static async login(req: Request, res: Response) {
    const { email, password } = req.body;

    try {
      const userLogin = await prisma.user.findUnique({
        where: {
          email
        }
      });

      if (!userLogin) {
        return res.status(404).json({
          message: "Usuário não encontrado"
        });
      }

      const passwordMatch = await bcrypt.compare(
        password,
        userLogin.password
      );

      if (!passwordMatch) {
        return res.status(401).json({
          message: "Senha inválida"
        });
      }

      const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_FALLBACK

      if (!secret) {
        return res.status(401).json({
          message: "Não autorizado"
        })
      }

      if (userLogin.twoFactorEnabled && userLogin.twoFactorSecret) {
        const tempToken = jwt.sign(
          { sub: userLogin.id, is2faPending: true },
          secret,
          { expiresIn: "10m" }
        );
        return res.status(200).json({
          require2fa: true,
          tempToken,
          message: "Autenticação em duas etapas necessária",
        });
      }

      const token = jwt.sign(
        { sub: userLogin.id, id: userLogin.id, tenantId: userLogin.tenantId },
        secret,
        { expiresIn: "7d" }
      );

      const session = await createUserSession(userLogin.id, token, req);

      res.cookie("token", token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000
      });

      return res.status(200).json({
        message: "Login realizado com sucesso!",
        token,
        sessionId: session.id,
        user: {
          id: userLogin.id,
          name: userLogin.name,
          email: userLogin.email
        }
      });
    } catch (error) {
      console.log(error)

      return res.status(500).json({
        message: "Erro interno do servidor",
      });
    }
  }

  static async GetUsers(req: Request, res: Response) {

    try {
      const userId = (req as Request & { user?: { id: string } }).user?.id;

      if (!userId) {
        return res.status(401).json({
          message: "Não autorizado"
        });
      }

      const user = await prisma.user.findUnique({
        where: {
          id: userId
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          birthdate: true,
          address: true,
          avatarUrl: true,
          createdAt: true,
          subscription: {
            select: {
              plan: true,
              status: true,
              billingCycle: true,
              currentPeriodEnd: true,
            },
          },
        }
      });

      if (!user) {
        return res.status(404).json({
          message: 'Usuário não encontrado'
        });
      }

      return res.status(200).json(user);
    }
    catch (error) {
      console.log(error);
      return res.status(500).json({
        message: "Erro interno do servidor"
      });
    }
  }

  static async ExportPersonalData(req: AuthenticatedRequest, res: Response) {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: "Não autorizado" });

    try {
      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          birthdate: true,
          address: true,
          avatarUrl: true,
          createdAt: true,
          updatedAt: true,
          notificationPreferences: {
            select: {
              transactions: true,
              budgetAlerts: true,
              savingsGoals: true,
              monthlyReports: true,
              marketing: true,
              createdAt: true,
              updatedAt: true,
            },
          },
          privacyConsentEvents: {
            orderBy: { createdAt: "asc" },
            select: { purpose: true, version: true, granted: true, createdAt: true },
          },
          sessions: {
            orderBy: { createdAt: "asc" },
            select: {
              device: true,
              browser: true,
              os: true,
              ipAddress: true,
              lastActiveAt: true,
              createdAt: true,
            },
          },
          emailNotifications: {
            orderBy: { createdAt: "asc" },
            select: {
              notificationKey: true,
              preferenceKey: true,
              toEmail: true,
              subject: true,
              text: true,
              status: true,
              attempts: true,
              sentAt: true,
              createdAt: true,
            },
          },
          subscription: {
            select: {
              plan: true,
              status: true,
              price: true,
              billingCycle: true,
              currentPeriodStart: true,
              currentPeriodEnd: true,
              cardLastFour: true,
              cardBrand: true,
              mercadoPagoPaymentId: true,
              mercadoPagoSubscriptionId: true,
              createdAt: true,
              updatedAt: true,
              invoices: {
                orderBy: { date: "asc" },
                select: {
                  amount: true,
                  status: true,
                  date: true,
                  pdfUrl: true,
                  mercadoPagoPaymentId: true,
                  createdAt: true,
                },
              },
            },
          },
          tenant: {
            select: {
              createdAt: true,
              updatedAt: true,
              transactions: { orderBy: { date: "asc" } },
              recurringTransactions: { orderBy: { createdAt: "asc" } },
              budgets: { orderBy: { createdAt: "asc" } },
              savingGoals: { orderBy: { createdAt: "asc" } },
              debts: {
                orderBy: { createdAt: "asc" },
                include: { installments: { orderBy: { installmentNumber: "asc" } } },
              },
            },
          },
        },
      });

      if (!user) return res.status(404).json({ message: "Usuário não encontrado" });

      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Content-Disposition", `attachment; filename="budget-manager-export-${new Date().toISOString().slice(0, 10)}.json"`);
      return res.status(200).json({
        format: "budget-manager-data-export-v1",
        exportedAt: new Date().toISOString(),
        data: user,
      });
    } catch (error) {
      console.error("Erro no ExportPersonalData:", error);
      return res.status(500).json({ message: "Não foi possível exportar seus dados" });
    }
  }

  static async MeController(req: Request, res: Response) {

    const token = req.cookies?.token

    const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_FALLBACK

    if (!token) {
      return res.status(401).json({ message: "Não autorizado" });
    }

    if (!secret) {
      return res.status(500).json({ message: "Chave secreta não configurada" });
    }

    try {
      const decoded = jwt.verify(token, secret) as TokenPayload

      const user = await prisma.user.findUnique({
        where: { id: decoded.id },
        select: {
          id: true,
          name: true,
          email: true,
        }
      })

      if (!user) {
        return res.status(404).json({ message: "Usuário não encontrado" });
      }

      return res.json({
        id: user.id,
        name: user.name,
        email: user.email,
      });
    } catch (error) {
      return res.status(401).json({ message: "Token inválido ou expirado" });
    }
  }

  static async GoogleLoginController(req: Request, res: Response) {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({
        message: "Token ausente"
      });
    }
    try {
      const decodedToken = await authAdmin.verifyIdToken(token);
      const { name, email } = decodedToken;
      if (!email) {
        return res.status(400).json({
          message: "Email não fornecido com o Google"
        });
      }
      let user = await prisma.user.findUnique({
        where: { email }
      });
      if (!user) {
        if (!hasRequiredLegalAcknowledgements(req.body)) {
          return res.status(400).json({
            code: "PRIVACY_ACKNOWLEDGEMENT_REQUIRED",
            message: "Para criar a conta, aceite os Termos de Serviço e confirme a leitura da Política de Privacidade.",
          });
        }
        user = await prisma.user.create({
          data: createAccountData(name || "Usuario Google", email, "", req.body.marketingConsent === true),
        });
      }
      const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_FALLBACK;
      if (!secret) {
        return res.status(500).json({
          message: "Chave secreta não configurada"
        });
      }
      const appToken = jwt.sign(
        { sub: user.id, id: user.id, tenantId: user.tenantId },
        secret,
        { expiresIn: "7d" }
      );
      const session = await createUserSession(user.id, appToken, req);
      res.cookie("token", appToken, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 7 * 24 * 60 * 60 * 1000
      });
      return res.status(200).json({
        message: "Login com Google realizado com sucesso!",
        token: appToken,
        sessionId: session.id,
        user: {
          id: user.id,
          name: user.name,
          email: user.email
        }
      });
    } catch (error) {
      console.error("Erro no GoogleLoginController:", error);
      return res.status(401).json({ message: "Token inválido ou expirado" });
    }
  }

  static async FacebookLoginController(req: Request, res: Response) {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({
        message: "Token ausente"
      });
    }
    try {
      const decodedToken = await authAdmin.verifyIdToken(token);
      const { name, email } = decodedToken;
      if (!email) {
        return res.status(400).json({
          message: "Email não fornecido com o Facebook"
        });
      }
      let user = await prisma.user.findUnique({
        where: { email }
      });
      if (!user) {
        if (!hasRequiredLegalAcknowledgements(req.body)) {
          return res.status(400).json({
            code: "PRIVACY_ACKNOWLEDGEMENT_REQUIRED",
            message: "Para criar a conta, aceite os Termos de Serviço e confirme a leitura da Política de Privacidade.",
          });
        }
        user = await prisma.user.create({
          data: createAccountData(name || "Usuario Facebook", email, "", req.body.marketingConsent === true),
        });
      }
      const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_FALLBACK;
      if (!secret) {
        return res.status(500).json({
          message: "Chave secreta não configurada"
        });
      }
      const appToken = jwt.sign(
        { sub: user.id, id: user.id, tenantId: user.tenantId },
        secret,
        { expiresIn: "7d" }
      );
      const session = await createUserSession(user.id, appToken, req);
      res.cookie("token", appToken, {
        httpOnly: true,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production"
      });
      return res.status(200).json({
        message: "Login com Facebook realizado com sucesso!",
        token: appToken,
        sessionId: session.id,
        user: {
          id: user.id,
          name: user.name,
          email: user.email
        }
      });
    } catch (error) {
      console.error("Erro no FacebookLoginController:", error);
      return res.status(401).json({
        message: "Token inválido ou erro no login social",
        data: error
      });
    }
  }

  static async GitHubLoginController(req: Request, res: Response) {
    const { token } = req.body;
    if (!token) {
      return res.status(400).json({
        message: "Token ausente"
      });
    }
    try {
      const decodedToken = await authAdmin.verifyIdToken(token);
      const { name, email } = decodedToken;
      if (!email) {
        return res.status(400).json({
          message: "Email não fornecido pelo GitHub"
        });
      }
      let user = await prisma.user.findUnique({
        where: { email }
      });
      if (!user) {
        if (!hasRequiredLegalAcknowledgements(req.body)) {
          return res.status(400).json({
            code: "PRIVACY_ACKNOWLEDGEMENT_REQUIRED",
            message: "Para criar a conta, aceite os Termos de Serviço e confirme a leitura da Política de Privacidade.",
          });
        }
        user = await prisma.user.create({
          data: createAccountData(name || "Usuario GitHub", email, "", req.body.marketingConsent === true),
        });
      }
      const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_FALLBACK;
      if (!secret) {
        return res.status(500).json({
          message: "Chave secreta não declarada"
        });
      }
      const appToken = jwt.sign(
        { sub: user.id, id: user.id, tenantId: user.tenantId },
        secret,
        { expiresIn: "7d" }
      );
      const session = await createUserSession(user.id, appToken, req);
      res.cookie("token", appToken, {
        httpOnly: true,
        maxAge: 7 * 24 * 60 * 60 * 1000,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production"
      });
      return res.status(200).json({
        message: "Login GitHub realizado com sucesso",
        token: appToken,
        sessionId: session.id,
        user: {
          id: user.id,
          name: user.name,
          email: user.email
        }
      });
    } catch (error) {
      console.error("Erro no GitHubLoginController:", error);
      return res.status(401).json({ message: "Token inválido ou expirado" });
    }
  }  

  static async UpdateUser(req: Request, res: Response) {
    try {
      const userId = (req as Request & { user?: { id: string } }).user?.id;

      if (!userId) {
        return res.status(401).json({
          message: "Não autorizado"
        });
      }

      const { name, phone, birthdate, address, avatarUrl } = req.body;

      let parsedBirthdate: Date | null | undefined;
      if (birthdate !== undefined) {
        if (birthdate === null || birthdate === "") {
          parsedBirthdate = null;
        } else {
          const d = new Date(birthdate);
          if (isNaN(d.getTime())) {
            return res.status(400).json({ message: "Data de nascimento inválida." });
          }
          parsedBirthdate = d;
        }
      }

      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: {
          name: name !== undefined ? String(name).trim() : undefined,
          phone: phone !== undefined ? (phone === null ? null : String(phone).trim()) : undefined,
          birthdate: parsedBirthdate,
          address: address !== undefined ? (address === null ? null : String(address).trim()) : undefined,
          avatarUrl: avatarUrl !== undefined ? (avatarUrl ? String(avatarUrl).trim() : null) : undefined,
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          birthdate: true,
          address: true,
          avatarUrl: true,
          createdAt: true,
          subscription: {
            select: {
              plan: true,
              status: true,
              billingCycle: true,
              currentPeriodEnd: true,
            },
          },
        }
      });

      return res.status(200).json(updatedUser);
    } catch (error) {
      console.error("Erro no UpdateUser:", error);
      return res.status(500).json({
        message: "Erro interno do servidor"
      });
    }
  }

  static async DeleteAccount(req: AuthenticatedRequest, res: Response) {
    try {
      const userId = req.user?.id;

      if (!userId) {
        return res.status(401).json({
          message: "Não autorizado"
        });
      }

      if (req.body?.confirmation !== "EXCLUIR") {
        return res.status(400).json({
          message: "Confirme a exclusão digitando EXCLUIR.",
        });
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          tenantId: true,
          subscription: {
            select: { status: true, mercadoPagoSubscriptionId: true },
          },
        },
      });

      if (!user) {
        return res.status(404).json({
          message: "Usuário não encontrado"
        });
      }
      if (
        user.subscription?.mercadoPagoSubscriptionId &&
        ["active", "pending"].includes(user.subscription.status)
      ) {
        const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN || process.env.MARKETPAID_ACESS_TOKEN;
        if (!accessToken) {
          return res.status(503).json({ message: "Configure o Mercado Pago antes de excluir esta conta." });
        }
        const mercadoPago = new MercadoPagoConfig({ accessToken, options: { timeout: 8000 } });
        await new PreApproval(mercadoPago).update({
          id: user.subscription.mercadoPagoSubscriptionId,
          body: { status: "cancelled" },
        });
      }

      const tenant = await prisma.tenant.findUnique({
        where: { id: user.tenantId },
        select: { _count: { select: { users: true } } },
      });
      if (!tenant) return res.status(404).json({ message: "Workspace não encontrado" });

      const sharedWorkspaceDataRetained = tenant._count.users > 1;
      await prisma.$transaction(async (tx) => {
        if (sharedWorkspaceDataRetained) {
          await tx.user.delete({ where: { id: userId } });
          return;
        }
        await tx.transaction.deleteMany({ where: { tenantId: user.tenantId } });
        await tx.tenant.delete({ where: { id: user.tenantId } });
      });

      res.clearCookie("token");

      return res.status(200).json({
        message: "Conta excluída com sucesso",
        sharedWorkspaceDataRetained,
      });
    } catch (error) {
      console.error("Erro no DeleteAccount:", error);
      return res.status(502).json({
        message: "Não foi possível concluir a exclusão. Tente novamente ou contate o suporte.",
      });
    }
  }


  static async ChangePassword(req: Request, res: Response) {
    try {
      const userId = (req as Request & { user?: { id: string } }).user?.id;

      if (!userId) {
        return res.status(401).json({
          message: "Não autorizado",
        });
      }

      const { currentPassword, newPassword } = req.body;

      if (!currentPassword || !newPassword) {
        return res.status(400).json({
          message: "Senha atual e nova senha são obrigatórias.",
        });
      }

      if (typeof newPassword !== "string" || newPassword.length < 6) {
        return res.status(400).json({
          message: "A nova senha deve ter no mínimo 6 caracteres.",
        });
      }

      const user = await prisma.user.findUnique({
        where: { id: userId },
      });

      if (!user) {
        return res.status(404).json({
          message: "Usuário não encontrado.",
        });
      }

      if (!user.password) {
        return res.status(400).json({
          message: "Conta vinculada a login social não possui senha cadastrada.",
        });
      }

      const isMatch = await bcrypt.compare(currentPassword, user.password);
      if (!isMatch) {
        return res.status(400).json({
          message: "Senha atual incorreta.",
        });
      }

      const isSamePassword = await bcrypt.compare(newPassword, user.password);
      if (isSamePassword) {
        return res.status(400).json({
          message: "A nova senha não pode ser igual à senha atual.",
        });
      }

      const hashedPassword = await bcrypt.hash(newPassword, 10);

      await prisma.user.update({
        where: { id: userId },
        data: {
          password: hashedPassword,
        },
      });

      return res.status(200).json({
        message: "Senha alterada com sucesso!",
      });
    } catch (error) {
      console.error("Erro no ChangePassword:", error);
      return res.status(500).json({
        message: "Erro interno ao alterar a senha.",
      });
    }
  }

}

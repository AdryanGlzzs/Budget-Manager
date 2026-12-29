import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma";
import { hashSessionToken, sessionMatchesClaims } from "./sessionAuth";

interface TokenPayLoad {
  id?: string;
  sub?: string;
  sessionId?: string;
  tenantId?: string;
  iat?: number;
  exp?: number;
}

export interface AuthenticatedRequest extends Request {
  user?: {
    id: string;
  };
  sessionId?: string;
}

export const AuthMiddleware = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const authHeader = req.headers.authorization;
  let token = authHeader ? authHeader.split(" ")[1] : null;

  if (!token && req.cookies && req.cookies.token) {
    token = req.cookies.token;
  }

  if (!token) {
    return res.status(401).json({
      message: "Token de autenticação não fornecido",
    });
  }

  const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_FALLBACK;

  if (!secret) {
    throw new Error("JWT_SECRET não está definido nas variáveis de ambiente.");
  }

  let decoded: TokenPayLoad;
  try {
    const verified = jwt.verify(token, secret);
    if (typeof verified === "string") {
      return res.status(401).json({ message: "Token inválido" });
    }
    decoded = verified as TokenPayLoad;
  } catch {
    return res.status(401).json({
      message: "Token inválido ou expirado",
    });
  }

  const userId = decoded.id || decoded.sub;
  if (!userId) {
    return res.status(401).json({ message: "Token inválido" });
  }

  try {
    const session = await prisma.session.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { user: { select: { id: true, tenantId: true } } },
    });

    if (!sessionMatchesClaims(session, { userId })) {
      return res.status(401).json({
        message: "Sessão revogada ou não encontrada",
      });
    }

    req.sessionId = session.id;
    req.user = { id: userId };
    void prisma.session.update({
      where: { id: session.id },
      data: { lastActiveAt: new Date() },
    }).catch((error) => {
      console.error("Erro ao atualizar atividade da sessão:", error);
    });
    return next();
  } catch (error) {
    console.error("Erro ao validar sessão:", error);
    return res.status(500).json({ message: "Erro ao validar sessão" });
  }
};

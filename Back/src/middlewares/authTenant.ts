import jwt from 'jsonwebtoken'
import { createTenantPrisma } from '../lib/prisma'
import { Request, Response, NextFunction } from 'express'
import { prisma } from '../lib/prisma'
import { hashSessionToken, sessionMatchesClaims } from './sessionAuth'

type TenantAuthenticatedRequest = Request & {
    userId?: string;
    tenantId?: string;
    prisma: ReturnType<typeof createTenantPrisma>;
}

interface TokenPayload {
    sub?: string;
    id?: string;
    tenantId?: string;
}

export async function AuthTenantId(req: Request, res: Response, next: NextFunction) {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).json({ error: 'Token não fornecido' });
    }

    const parts = authHeader.split(" ")

    if (parts.length !== 2 || parts[0] !== 'Bearer') {
        return res.status(401).json({ error: 'Formato do token inválido' });
    }

    const token = parts[1]
    if (!token) {
        return res.status(401).json({ error: 'Token inválido' });
    }

    try {
        const secret = process.env.JWT_SECRET || process.env.JWT_SECRET_FALLBACK
        if (!secret) {
            return res.status(500).json({ error: 'Chave secreta não configurada no servidor' })
        }

        const verified = jwt.verify(token, secret)
        if (typeof verified === "string") {
            return res.status(401).json({ error: 'Token inválido' });
        }

        const decoded = verified as TokenPayload
        const userId = decoded.sub || decoded.id
        const tenantId = decoded.tenantId
        if (!userId || !tenantId) {
            return res.status(401).json({ error: 'Token inválido' });
        }

        const session = await prisma.session.findUnique({
            where: { tokenHash: hashSessionToken(token) },
            include: { user: { select: { id: true, tenantId: true } } },
        })
        if (!sessionMatchesClaims(session, { userId, tenantId })) {
            return res.status(401).json({ error: 'Sessão revogada ou não encontrada' });
        }

        const tenantRequest = req as TenantAuthenticatedRequest
        tenantRequest.userId = userId
        tenantRequest.tenantId = tenantId
        tenantRequest.prisma = createTenantPrisma(tenantId)
        void prisma.session.update({
            where: { id: session.id },
            data: { lastActiveAt: new Date() },
        }).catch((error) => {
            console.error("Erro ao atualizar atividade da sessão:", error);
        });

        return next()
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ error: 'Token inválido' });
        }
        console.error("Erro ao validar sessão do tenant:", error);
        return res.status(500).json({ error: 'Erro ao validar sessão' });
    }
}
import crypto from "crypto";

export interface SessionClaims {
  userId: string;
  tenantId?: string;
}

export interface SessionRecord {
  userId: string;
  user: {
    tenantId: string;
  };
}

export function hashSessionToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function sessionMatchesClaims(
  session: SessionRecord | null,
  claims: SessionClaims,
): session is SessionRecord {
  return Boolean(
    session &&
    session.userId === claims.userId &&
    (!claims.tenantId || session.user.tenantId === claims.tenantId),
  );
}

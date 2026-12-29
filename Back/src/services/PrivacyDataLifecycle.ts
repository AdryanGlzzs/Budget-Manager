import { prisma } from "../lib/prisma";
import { getPrivacyRetentionCutoffs } from "../privacy/privacyRetention";

const RETENTION_INTERVAL_MS = 24 * 60 * 60 * 1000;

export async function purgeExpiredPrivacyData(now = new Date()) {
  const cutoffs = getPrivacyRetentionCutoffs(now);
  const [emailLogs, sessions] = await prisma.$transaction([
    prisma.emailNotificationLog.deleteMany({
      where: { createdAt: { lt: cutoffs.emailLogsBefore } },
    }),
    prisma.session.deleteMany({
      where: { createdAt: { lt: cutoffs.sessionsBefore } },
    }),
  ]);

  return { emailLogs: emailLogs.count, sessions: sessions.count };
}

export function startPrivacyDataRetentionScheduler() {
  const run = () => {
    void purgeExpiredPrivacyData().then((result) => {
      if (result.emailLogs || result.sessions) {
        console.info("[PrivacyDataLifecycle] Dados expirados removidos:", result);
      }
    }).catch((error) => {
      console.error("[PrivacyDataLifecycle] Falha ao remover dados expirados:", error);
    });
  };

  run();
  return setInterval(run, RETENTION_INTERVAL_MS);
}

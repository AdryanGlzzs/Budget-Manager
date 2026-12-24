import { Prisma } from "@prisma/client";
import nodemailer from "nodemailer";
import type { Transporter } from "nodemailer";
import { prisma } from "../lib/prisma";

type PreferenceKey = "transactions" | "budgetAlerts" | "savingsGoals" | "monthlyReports";

interface NotificationRecipient {
  id: string;
  name: string;
  email: string;
  notificationPreferences: {
    transactions: boolean;
    budgetAlerts: boolean;
    savingsGoals: boolean;
    monthlyReports: boolean;
  } | null;
}

interface TransactionNotification {
  id: string;
  name: string;
  category: string;
  amount: Prisma.Decimal | number | string;
  type: string;
  status: boolean;
  date: Date;
}

interface BudgetNotification {
  id: string;
  name: string;
  spent: Prisma.Decimal | number | string;
  limit: Prisma.Decimal | number | string;
}

interface SavingsGoalNotification {
  id: string;
  name: string;
  current: Prisma.Decimal | number | string;
  target: Prisma.Decimal | number | string;
}

const MAX_ATTEMPTS = 5;
const MAX_BATCH_SIZE = 25;
const RETRY_BASE_MS = 60_000;
const LOCK_TIMEOUT_MS = 10 * 60_000;
const MONTHLY_REPORT_GRACE_DAYS = 3;
const DEFAULT_PREFERENCES: Record<PreferenceKey, boolean> = {
  transactions: true,
  budgetAlerts: true,
  savingsGoals: true,
  monthlyReports: false,
};

let transporter: Transporter | null = null;
let queueProcessing = false;

function getTransporter() {
  if (transporter) return transporter;

  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD } = process.env;
  const from = process.env.SMTP_FROM || SMTP_USER;
  const port = Number(SMTP_PORT || 587);
  const password = SMTP_HOST === "smtp.gmail.com"
    ? SMTP_PASSWORD?.replace(/\s/g, "")
    : SMTP_PASSWORD;

  if (
    !SMTP_HOST ||
    !SMTP_USER ||
    !password ||
    !from ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    throw new Error("SMTP não configurado. Defina SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD e SMTP_FROM.");
  }

  transporter = nodemailer.createTransport({
    host: SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    auth: { user: SMTP_USER, pass: password },
  });

  return transporter;
}

function formatAmount(amount: Prisma.Decimal | number | string) {
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(Number(amount));
}

function preferenceEnabled(recipient: NotificationRecipient, preferenceKey: PreferenceKey) {
  return recipient.notificationPreferences?.[preferenceKey] ?? DEFAULT_PREFERENCES[preferenceKey];
}

function isPreferenceKey(value: string): value is PreferenceKey {
  return value in DEFAULT_PREFERENCES;
}

async function enqueueEmails(
  recipients: NotificationRecipient[],
  preferenceKey: PreferenceKey,
  notificationKey: string,
  subject: string,
  createText: (recipient: NotificationRecipient) => string,
) {
  const optedIn = recipients.filter((recipient) => preferenceEnabled(recipient, preferenceKey));
  if (optedIn.length === 0) return;

  await prisma.emailNotificationLog.createMany({
    data: optedIn.map((recipient) => ({
      userId: recipient.id,
      notificationKey,
      preferenceKey,
      toEmail: recipient.email,
      subject,
      text: createText(recipient),
    })),
    skipDuplicates: true,
  });

  void processEmailNotificationQueue().catch((error) => {
    console.error("Erro ao processar a fila de e-mails:", error);
  });
}

async function getTenantRecipients(tenantId: string): Promise<NotificationRecipient[]> {
  return prisma.user.findMany({
    where: { tenantId },
    select: {
      id: true,
      name: true,
      email: true,
      notificationPreferences: {
        select: {
          transactions: true,
          budgetAlerts: true,
          savingsGoals: true,
          monthlyReports: true,
        },
      },
    },
  });
}

export async function notifyTransactionsCreated(
  tenantId: string,
  transactions: TransactionNotification[],
) {
  const completedTransactions = transactions.filter((transaction) => transaction.status);
  if (completedTransactions.length === 0) return;

  try {
    const recipients = await getTenantRecipients(tenantId);
    const optedIn = recipients.filter((recipient) =>
      preferenceEnabled(recipient, "transactions"),
    );
    if (optedIn.length === 0) return;

    const queuedEmails = optedIn.flatMap((recipient) =>
      completedTransactions.map((transaction) => {
        const kind = transaction.type === "revenue" ? "Receita" : "Despesa";
        return {
          userId: recipient.id,
          notificationKey: `transaction:${transaction.id}`,
          preferenceKey: "transactions",
          toEmail: recipient.email,
          subject: `${kind} registrada: ${transaction.name}`,
          text:
            `Olá, ${recipient.name}.\n\nUma ${kind.toLowerCase()} foi registrada na sua conta.\n\n` +
            `Descrição: ${transaction.name}\nCategoria: ${transaction.category}\n` +
            `Valor: ${formatAmount(transaction.amount)}\n` +
            `Data: ${new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" }).format(transaction.date)}\n\n` +
            "Acesse o Budget Manager para ver os detalhes.",
        };
      }),
    );
    for (let index = 0; index < queuedEmails.length; index += 100) {
      await prisma.emailNotificationLog.createMany({
        data: queuedEmails.slice(index, index + 100),
        skipDuplicates: true,
      });
    }

    void processEmailNotificationQueue().catch((error) => {
      console.error("Erro ao processar a fila de e-mails:", error);
    });
  } catch (error) {
    console.error(
      `Não foi possível enfileirar os e-mails de ${completedTransactions.length} transação(ões):`,
      error,
    );
  }
}

export async function notifyTransactionCreated(
  tenantId: string,
  transaction: TransactionNotification,
) {
  await notifyTransactionsCreated(tenantId, [transaction]);
}

export async function notifyBudgetThresholdCrossed(
  tenantId: string,
  budget: BudgetNotification,
  previousSpent: number,
) {
  const limit = Number(budget.limit);
  const spent = Number(budget.spent);
  if (limit <= 0) return;

  const previousRatio = previousSpent / limit;
  const currentRatio = spent / limit;
  const threshold = currentRatio >= 1 && previousRatio < 1
    ? 100
    : currentRatio >= 0.8 && previousRatio < 0.8
      ? 80
      : null;
  if (!threshold) return;

  try {
    const recipients = await getTenantRecipients(tenantId);
    await enqueueEmails(
      recipients,
      "budgetAlerts",
      `budget:${budget.id}:${threshold}:${new Date().toISOString().slice(0, 7)}`,
      `Alerta de orçamento: ${budget.name}`,
      (recipient) =>
        `Olá, ${recipient.name}.\n\nO orçamento "${budget.name}" atingiu ${threshold}% do limite.\n\nGasto: ${formatAmount(spent)}\nLimite: ${formatAmount(limit)}\n\nAcesse o Budget Manager para acompanhar seu orçamento.`,
    );
  } catch (error) {
    console.error(`Não foi possível enfileirar o alerta do orçamento ${budget.id}:`, error);
  }
}

export async function notifySavingsGoalMilestone(
  tenantId: string,
  goal: SavingsGoalNotification,
  previousCurrent: number,
) {
  const target = Number(goal.target);
  const current = Number(goal.current);
  if (target <= 0) return;

  const previousProgress = previousCurrent / target;
  const currentProgress = current / target;
  const milestones = [25, 50, 75, 100];
  const milestone = milestones
    .filter((value) => previousProgress < value / 100 && currentProgress >= value / 100)
    .at(-1);
  if (!milestone) return;

  try {
    const recipients = await getTenantRecipients(tenantId);
    await enqueueEmails(
      recipients,
      "savingsGoals",
      `savings-goal:${goal.id}:milestone:${milestone}`,
      `Meta de economia: ${goal.name} chegou a ${milestone}%`,
      (recipient) =>
        `Olá, ${recipient.name}.\n\nSua meta "${goal.name}" chegou a ${milestone}%.\n\nEconomizado: ${formatAmount(current)}\nObjetivo: ${formatAmount(target)}\n\nContinue assim! Acesse o Budget Manager para acompanhar seu progresso.`,
    );
  } catch (error) {
    console.error(`Não foi possível enfileirar o aviso da meta ${goal.id}:`, error);
  }
}

export async function enqueueMonthlyReports(now = new Date()) {
  const reportMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const nextMonth = new Date(Date.UTC(reportMonth.getUTCFullYear(), reportMonth.getUTCMonth() + 1, 1));
  const periodKey = `${reportMonth.getUTCFullYear()}-${String(reportMonth.getUTCMonth() + 1).padStart(2, "0")}`;

  const recipients = await prisma.user.findMany({
    where: {
      notificationPreferences: { is: { monthlyReports: true } },
    },
    select: {
      id: true,
      name: true,
      email: true,
      tenantId: true,
      notificationPreferences: {
        select: {
          transactions: true,
          budgetAlerts: true,
          savingsGoals: true,
          monthlyReports: true,
        },
      },
    },
  });

  const tenantIds = [...new Set(recipients.map((recipient) => recipient.tenantId))];
  const totalsByTenant = new Map<string, { revenue: number; expenses: number; count: number }>();

  await Promise.all(tenantIds.map(async (tenantId) => {
    const grouped = await prisma.transaction.groupBy({
      by: ["type"],
      where: {
        tenantId,
        date: { gte: reportMonth, lt: nextMonth },
      },
      _sum: { amount: true },
      _count: { _all: true },
    });

    totalsByTenant.set(tenantId, grouped.reduce(
      (totals, result) => {
        if (result.type === "revenue") totals.revenue = Number(result._sum.amount ?? 0);
        if (result.type === "expense") totals.expenses = Number(result._sum.amount ?? 0);
        totals.count += result._count._all;
        return totals;
      },
      { revenue: 0, expenses: 0, count: 0 },
    ));
  }));

  for (const recipient of recipients) {
    const totals = totalsByTenant.get(recipient.tenantId) ?? { revenue: 0, expenses: 0, count: 0 };
    const monthLabel = new Intl.DateTimeFormat("pt-BR", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(reportMonth);
    const subject = `Seu resumo financeiro de ${monthLabel}`;
    const text =
      `Olá, ${recipient.name}.\n\nEste é o resumo financeiro de ${monthLabel}.\n\n` +
      `Receitas: ${formatAmount(totals.revenue)}\n` +
      `Despesas: ${formatAmount(totals.expenses)}\n` +
      `Saldo do período: ${formatAmount(totals.revenue - totals.expenses)}\n` +
      `Transações registradas: ${totals.count}\n\n` +
      "Acesse o Budget Manager para analisar seus dados.";

    try {
      await prisma.emailNotificationLog.createMany({
        data: [{
          userId: recipient.id,
          notificationKey: `monthly-report:${periodKey}`,
          preferenceKey: "monthlyReports",
          toEmail: recipient.email,
          subject,
          text,
        }],
        skipDuplicates: true,
      });
    } catch (error) {
      console.error(`Não foi possível enfileirar o relatório mensal para o usuário ${recipient.id}:`, error);
    }
  }

  void processEmailNotificationQueue().catch((error) => {
    console.error("Erro ao processar a fila de e-mails:", error);
  });
}

export async function processEmailNotificationQueue(now = new Date()) {
  if (queueProcessing) return;
  queueProcessing = true;

  try {
    const expiredLock = new Date(now.getTime() - LOCK_TIMEOUT_MS);
    await prisma.emailNotificationLog.updateMany({
      where: {
        status: "sending",
        lockedAt: { lt: expiredLock },
        attempts: { lt: MAX_ATTEMPTS },
      },
      data: { status: "queued", lockedAt: null },
    });
    await prisma.emailNotificationLog.updateMany({
      where: {
        status: "sending",
        lockedAt: { lt: expiredLock },
        attempts: { gte: MAX_ATTEMPTS },
      },
      data: { status: "failed", lockedAt: null },
    });

    const queued = await prisma.emailNotificationLog.findMany({
      where: { status: "queued", nextAttemptAt: { lte: now }, attempts: { lt: MAX_ATTEMPTS } },
      orderBy: { createdAt: "asc" },
      take: MAX_BATCH_SIZE,
    });

    for (const notification of queued) {
      const claimed = await prisma.emailNotificationLog.updateMany({
        where: { id: notification.id, status: "queued" },
        data: {
          status: "sending",
          attempts: { increment: 1 },
          lockedAt: now,
        },
      });
      if (claimed.count === 0) continue;

      try {
        const recipient = await prisma.user.findUnique({
          where: { id: notification.userId },
          select: { notificationPreferences: true },
        });
        if (!isPreferenceKey(notification.preferenceKey)) {
          await prisma.emailNotificationLog.update({
            where: { id: notification.id },
            data: {
              status: "failed",
              lockedAt: null,
              lastError: "Preferência de notificação inválida.",
            },
          });
          console.error(`Preferência inválida no e-mail de notificação ${notification.id}`);
          continue;
        }

        const preferenceKey = notification.preferenceKey;
        const enabled = recipient?.notificationPreferences?.[preferenceKey]
          ?? DEFAULT_PREFERENCES[preferenceKey];

        if (!recipient || !enabled) {
          await prisma.emailNotificationLog.update({
            where: { id: notification.id },
            data: { status: "skipped", lockedAt: null },
          });
          continue;
        }

        await getTransporter().sendMail({
          from: process.env.SMTP_FROM || process.env.SMTP_USER,
          to: notification.toEmail,
          subject: notification.subject,
          text: notification.text,
        });

        await prisma.emailNotificationLog.update({
          where: { id: notification.id },
          data: { status: "sent", sentAt: new Date(), lockedAt: null, lastError: null },
        });
      } catch (error) {
        const attempts = notification.attempts + 1;
        const isFinalAttempt = attempts >= MAX_ATTEMPTS;
        const retryDelay = Math.min(RETRY_BASE_MS * (2 ** (attempts - 1)), 6 * 60 * 60_000);
        const errorMessage = error instanceof Error ? error.message : String(error);

        await prisma.emailNotificationLog.update({
          where: { id: notification.id },
          data: {
            status: isFinalAttempt ? "failed" : "queued",
            lockedAt: null,
            nextAttemptAt: new Date(now.getTime() + retryDelay),
            lastError: errorMessage.slice(0, 1000),
          },
        });

        console.error(
          `Falha ao enviar e-mail de notificação ${notification.id} (tentativa ${attempts}/${MAX_ATTEMPTS}):`,
          error,
        );
      }
    }
  } finally {
    queueProcessing = false;
  }
}

export function startEmailNotificationScheduler() {
  let lastMonthlyPeriod = "";

  const run = async () => {
    const now = new Date();
    const previousMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const periodKey = `${previousMonth.getUTCFullYear()}-${String(previousMonth.getUTCMonth() + 1).padStart(2, "0")}`;

    if (periodKey !== lastMonthlyPeriod) {
      if (now.getUTCDate() <= MONTHLY_REPORT_GRACE_DAYS) {
        await enqueueMonthlyReports(now);
      }
      lastMonthlyPeriod = periodKey;
    }

    await processEmailNotificationQueue(now);
  };

  void run().catch((error) => {
    console.error("Erro ao executar o agendador de e-mails:", error);
  });

  return setInterval(() => {
    void run().catch((error) => {
      console.error("Erro ao executar o agendador de e-mails:", error);
    });
  }, 60_000);
}

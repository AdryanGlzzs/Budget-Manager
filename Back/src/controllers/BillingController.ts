import { Request, Response } from 'express';
import { MercadoPagoConfig, Payment, PreApproval, Invoice, WebhookSignatureValidator, InvalidWebhookSignatureError } from 'mercadopago';
import { prisma } from '../lib/prisma';
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware';
import { PlanPrices } from './PaymentController';

type BillingCycle = 'monthly' | 'yearly';
type PaidPlan = 'Pro' | 'Business';

interface CheckoutReference {
  userId: string;
  planName: PaidPlan;
  billingCycle: BillingCycle;
}

function parseCheckoutReference(value?: string | null): CheckoutReference | null {
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    if (
      typeof parsed?.userId !== 'string' ||
      !['Pro', 'Business'].includes(parsed.planName) ||
      !['monthly', 'yearly'].includes(parsed.billingCycle)
    ) return null;
    return parsed as CheckoutReference;
  } catch {
    return null;
  }
}

function expectedCharge(planName: PaidPlan, billingCycle: BillingCycle): number {
  const plan = PlanPrices[planName];
  return billingCycle === 'yearly' ? plan.priceYearly * 12 : plan.priceMonthly;
}

function matchesCharge(amount: number | undefined, currency: string | undefined, expected: number): boolean {
  return Number.isFinite(amount) && Math.round((amount as number) * 100) === Math.round(expected * 100) &&
    currency === 'BRL';
}

function isPrismaUniqueConflict(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error &&
    (error as { code?: string }).code === 'P2002';
}

export const BillingController = {
  async getBilling(req: AuthenticatedRequest, res: Response) {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Não autorizado' });

    try {
      const subscription = await prisma.subscription.upsert({
        where: { userId },
        update: {},
        create: {
          userId,
          plan: 'Free',
          status: 'active',
          price: 0,
          billingCycle: 'monthly',
          currentPeriodStart: new Date(),
        },
        include: { invoices: { orderBy: { date: 'desc' } } },
      });

      return res.status(200).json(subscription);
    } catch (error) {
      console.error('[BillingController.getBilling]', error);
      return res.status(500).json({ message: 'Erro ao buscar dados de faturamento' });
    }
  },

  async cancelSubscription(req: AuthenticatedRequest, res: Response) {
    const userId = req.user?.id;
    if (!userId) return res.status(401).json({ message: 'Não autorizado' });

    try {
      const subscription = await prisma.subscription.findUnique({ where: { userId } });
      if (!subscription) {
        return res.status(404).json({ message: 'Nenhuma assinatura ativa encontrada' });
      }
      if (subscription.status === 'cancelled') {
        return res.status(400).json({ message: 'Assinatura já está cancelada' });
      }

      if (subscription.mercadoPagoSubscriptionId) {
        const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN || process.env.MARKETPAID_ACESS_TOKEN;
        if (!accessToken) {
          return res.status(503).json({ message: 'Integração de pagamentos não está configurada' });
        }
        const client = new MercadoPagoConfig({ accessToken, options: { timeout: 8000 } });
        await new PreApproval(client).update({
          id: subscription.mercadoPagoSubscriptionId,
          body: { status: 'cancelled' },
        });
      }

      const updated = await prisma.subscription.update({
        where: { userId },
        data: { status: 'cancelled' },
      });
      return res.status(200).json({ message: 'Assinatura cancelada com sucesso', subscription: updated });
    } catch (error) {
      console.error('[BillingController.cancelSubscription]', error);
      return res.status(502).json({ message: 'Não foi possível cancelar a assinatura no provedor de pagamento' });
    }
  },

  async handleWebhook(req: Request, res: Response) {
    const secret = process.env.MERCADOPAGO_WEBHOOK_SECRET;
    if (!secret) {
      console.error('[BillingController.handleWebhook] MERCADOPAGO_WEBHOOK_SECRET não está configurado');
      return res.status(503).json({ message: 'Webhook de pagamento não está configurado' });
    }

    const rawDataId = req.query['data.id'] ?? req.body?.data?.id;
    let dataId: string | string[] | null = null;
    if (typeof rawDataId === 'string') dataId = rawDataId;
    else if (Array.isArray(rawDataId) && rawDataId.every((value) => typeof value === 'string')) {
      dataId = rawDataId;
    } else if (typeof rawDataId === 'number') dataId = String(rawDataId);

    try {
      WebhookSignatureValidator.validate({
        xSignature: req.headers['x-signature'],
        xRequestId: req.headers['x-request-id'],
        dataId,
        secret,
      });
    } catch (error) {
      if (error instanceof InvalidWebhookSignatureError) {
        console.warn('[BillingController.handleWebhook] Assinatura rejeitada:', error.reason);
        return res.status(401).json({ message: 'Assinatura do webhook inválida' });
      }
      throw error;
    }

    const resourceId = Array.isArray(dataId) ? dataId[0] : dataId;
    if (!resourceId) {
      return res.status(400).json({ message: 'Identificador do recurso ausente' });
    }

    const token = process.env.MERCADOPAGO_ACCESS_TOKEN || process.env.MARKETPAID_ACESS_TOKEN;
    if (!token) {
      console.error('[BillingController.handleWebhook] Token do Mercado Pago não configurado');
      return res.status(503).json({ message: 'Integração de pagamentos não está configurada' });
    }

    const eventType = String(
      req.body?.type || req.query?.type || req.body?.topic || req.query?.topic || req.body?.action || ''
    ).toLowerCase();
    const isPreapproval = eventType.includes('preapproval');
    const isAuthorizedPayment = eventType.includes('authorized_payment');
    const isPayment = !isAuthorizedPayment && eventType.includes('payment');
    if (!isPreapproval && !isAuthorizedPayment && !isPayment) {
      return res.status(200).json({ received: true, ignored: true });
    }

    try {
      const client = new MercadoPagoConfig({ accessToken: token, options: { timeout: 8000 } });

      if (isPreapproval) {
        const info = await new PreApproval(client).get({ id: String(resourceId) });
        const reference = parseCheckoutReference(info.external_reference);
        if (!reference || !info.id || !['authorized', 'pending', 'paused', 'cancelled'].includes(info.status || '')) {
          console.warn('[BillingController.handleWebhook] Preapproval sem referência de checkout válida');
          return res.status(200).json({ received: true, ignored: true });
        }

        const expected = expectedCharge(reference.planName, reference.billingCycle);
        if (
          info.auto_recurring?.transaction_amount !== undefined &&
          !matchesCharge(info.auto_recurring.transaction_amount, info.auto_recurring.currency_id, expected)
        ) {
          console.warn('[BillingController.handleWebhook] Valor/moeda do preapproval não confere com o catálogo');
          return res.status(400).json({ message: 'Dados da assinatura não conferem com o plano' });
        }
        const user = await prisma.user.findUnique({ where: { id: reference.userId }, select: { id: true } });
        if (!user) return res.status(200).json({ received: true, ignored: true });

        const current = await prisma.subscription.findUnique({ where: { userId: reference.userId } });
        const periodStillPaid = current?.currentPeriodEnd && current.currentPeriodEnd > new Date();
        const status = info.status === 'authorized'
          ? (current?.status === 'active' && periodStillPaid ? 'active' : 'pending')
          : info.status;
        await prisma.subscription.upsert({
          where: { userId: reference.userId },
          update: {
            plan: reference.planName,
            price: expected,
            billingCycle: reference.billingCycle,
            status,
            mercadoPagoSubscriptionId: info.id,
          },
          create: {
            userId: reference.userId,
            plan: reference.planName,
            price: expected,
            billingCycle: reference.billingCycle,
            status,
            mercadoPagoSubscriptionId: info.id,
          },
        });
        return res.status(200).json({ received: true });
      }

      let reference: CheckoutReference | null;
      let amount: number | undefined;
      let currency: string | undefined;
      let paymentId = String(resourceId);
      let providerStatus: string | undefined;
      let preapprovalId: string | undefined;
      let cardLastFour: string | null = null;
      let cardBrand: string | null = null;

      if (isAuthorizedPayment) {
        const invoice = await new Invoice(client).get({ id: paymentId });
        providerStatus = invoice.payment?.status;
        amount = invoice.transaction_amount;
        currency = invoice.currency_id;
        preapprovalId = invoice.preapproval_id;
        reference = parseCheckoutReference(invoice.external_reference);

        const relatedSubscription = preapprovalId
          ? await prisma.subscription.findUnique({ where: { mercadoPagoSubscriptionId: preapprovalId } })
          : null;
        if (!reference && relatedSubscription) {
          reference = {
            userId: relatedSubscription.userId,
            planName: relatedSubscription.plan as PaidPlan,
            billingCycle: relatedSubscription.billingCycle as BillingCycle,
          };
        }
      } else {
        const payment = await new Payment(client).get({ id: paymentId });
        providerStatus = payment.status;
        amount = payment.transaction_amount;
        currency = payment.currency_id;
        cardLastFour = payment.card?.last_four_digits || null;
        cardBrand = payment.payment_method_id || null;
        reference = parseCheckoutReference(payment.external_reference);
      }

      if (providerStatus !== 'approved') {
        return res.status(200).json({ received: true, pending: true });
      }
      if (!reference || !['Pro', 'Business'].includes(reference.planName)) {
        console.warn('[BillingController.handleWebhook] Pagamento aprovado sem referência válida');
        return res.status(400).json({ message: 'Referência do pagamento inválida' });
      }

      const expected = expectedCharge(reference.planName, reference.billingCycle);
      if (!matchesCharge(amount, currency, expected)) {
        console.warn('[BillingController.handleWebhook] Valor/moeda do pagamento não confere com o catálogo');
        return res.status(400).json({ message: 'Valor do pagamento não confere com o plano' });
      }

      const user = await prisma.user.findUnique({ where: { id: reference.userId }, select: { id: true } });
      if (!user) return res.status(200).json({ received: true, ignored: true });

      const existingInvoice = await prisma.invoice.findUnique({
        where: { mercadoPagoPaymentId: paymentId },
        select: { id: true },
      });
      if (existingInvoice) return res.status(200).json({ received: true, duplicate: true });

      const periodDays = reference.billingCycle === 'yearly' ? 365 : 30;
      await prisma.$transaction(async (tx) => {
        const subscription = await tx.subscription.findUnique({ where: { userId: reference.userId } });
        const now = new Date();
        const periodStart = subscription?.currentPeriodEnd && subscription.currentPeriodEnd > now
          ? subscription.currentPeriodEnd
          : now;
        const periodEnd = new Date(periodStart.getTime() + periodDays * 24 * 60 * 60 * 1000);

        const updatedSubscription = await tx.subscription.upsert({
          where: { userId: reference.userId },
          update: {
            plan: reference.planName,
            status: 'active',
            price: expected,
            billingCycle: reference.billingCycle,
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
            mercadoPagoPaymentId: paymentId,
            ...(preapprovalId && { mercadoPagoSubscriptionId: preapprovalId }),
            ...(cardLastFour && { cardLastFour }),
            ...(cardBrand && { cardBrand }),
          },
          create: {
            userId: reference.userId,
            plan: reference.planName,
            status: 'active',
            price: expected,
            billingCycle: reference.billingCycle,
            currentPeriodStart: periodStart,
            currentPeriodEnd: periodEnd,
            mercadoPagoPaymentId: paymentId,
            mercadoPagoSubscriptionId: preapprovalId,
            cardLastFour,
            cardBrand,
          },
        });

        await tx.invoice.create({
          data: {
            subscriptionId: updatedSubscription.id,
            amount: expected,
            status: 'paid',
            date: new Date(),
            mercadoPagoPaymentId: paymentId,
          },
        });
      });
      return res.status(200).json({ received: true });
    } catch (error) {
      if (isPrismaUniqueConflict(error)) {
        const duplicate = await prisma.invoice.findUnique({
          where: { mercadoPagoPaymentId: String(resourceId) },
          select: { id: true },
        });
        if (duplicate) return res.status(200).json({ received: true, duplicate: true });
      }
      console.error('[BillingController.handleWebhook]', error);
      return res.status(500).json({ message: 'Erro ao processar webhook' });
    }
  },
};

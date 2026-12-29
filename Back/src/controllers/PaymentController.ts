import { Request, Response } from 'express'
import { createPaymentService } from '../services/MarketPaid'
import { AuthenticatedRequest } from '../middlewares/AuthMiddleware'
import { prisma } from '../lib/prisma'
import { paymentSchema } from '../middlewares/PaymentMiddleware'
import { MercadoPagoConfig, PreApproval } from 'mercadopago'

export interface PlanConfig {
    priceMonthly: number
    priceYearly: number
    description: string
    features: string[]
    popular: boolean
}

export const PlanPrices: Record<string, PlanConfig> = {
    Free: {
        priceMonthly: 0,
        priceYearly: 0,
        description: "Plano Gratuito - Budget Manager",
        features: [
            "Acesso ao Dashboard Básico",
            "Até 2 contas bancárias",
            "Categorização automática",
            "Relatórios mensais simples",
            "Suporte por email",
        ],
        popular: false,
    },
    Pro: {
        priceMonthly: 29.90,
        priceYearly: 23.90,
        description: "Assinatura Plano Pro - Budget Manager",
        features: [
            "Tudo no plano Free",
            "Contas ilimitadas",
            "Metas de economia ilimitadas",
            "Relatórios avançados & AI Insights",
            "Exportação de dados (CSV, PDF)",
            "Suporte prioritário 24/7",
        ],
        popular: true,
    },
    Business: {
        priceMonthly: 79.90,
        priceYearly: 63.90,
        description: "Assinatura Plano Business - Budget Manager",
        features: [
            "Tudo no plano Pro",
            "Gestão de múltiplas moedas",
            "Faturamento & Notas Fiscais",
            "Acesso para contador",
            "API de Integração",
            "Manager dedicado",
        ],
        popular: false,
    },
}

export const PaymentController = {
    async getPlans(req: Request, res: Response) {
        const plans = Object.entries(PlanPrices).map(([name, config]) => ({
            name,
            priceMonthly: config.priceMonthly,
            priceYearly: config.priceYearly,
            description: config.description,
            features: config.features,
            popular: config.popular
        }))

        return res.status(200).json({ plans })
    },

    async processPayment(req: AuthenticatedRequest, res: Response) {
        try {
            const userId = req.user?.id;
            if (!userId) {
                return res.status(401).json({ message: "Usuário não autenticado." });
            }

            const parsed = paymentSchema.safeParse(req.body);
            if (!parsed.success) {
                return res.status(400).json({
                    message: "Dados de pagamento inválidos",
                    errors: parsed.error.flatten().fieldErrors,
                });
            }
            const {
                planName, billingCycle, email, payerFirstName, payerLastName,
                identificationType, identificationNumber, recurring,
            } = parsed.data;

            const selectedPlan = PlanPrices[planName]

            const isYearly = billingCycle === 'yearly'
            const unitPrice = isYearly ? selectedPlan.priceYearly : selectedPlan.priceMonthly
            const transactionAmount = isYearly ? unitPrice * 12 : unitPrice
            const user = await prisma.user.findUnique({
                where: { id: userId },
                select: { id: true, email: true },
            });
            if (!user) return res.status(404).json({ message: "Usuário não encontrado." });

            const existingSubscription = await prisma.subscription.findUnique({ where: { userId } });
            const now = new Date();
            const paidPeriodOpen = existingSubscription?.status === 'active' &&
                (!existingSubscription.currentPeriodEnd || existingSubscription.currentPeriodEnd > now);
            const cancelledPeriodOpen = existingSubscription?.status === 'cancelled' &&
                !!existingSubscription.currentPeriodEnd && existingSubscription.currentPeriodEnd > now;
            if (
                existingSubscription?.plan !== 'Free' &&
                (paidPeriodOpen || cancelledPeriodOpen)
            ) {
                return res.status(409).json({
                    message: "Já existe um plano pago ativo. Cancele-o ou aguarde o fim do período atual antes de contratar outro.",
                });
            }

            if (unitPrice === 0 || planName === 'Free') {
                if (existingSubscription?.status === 'pending' && existingSubscription.mercadoPagoSubscriptionId) {
                    const accessToken = process.env.MERCADOPAGO_ACCESS_TOKEN || process.env.MARKETPAID_ACESS_TOKEN;
                    if (!accessToken) {
                        return res.status(503).json({ message: "Integração de pagamentos não está configurada." });
                    }
                    await new PreApproval(new MercadoPagoConfig({ accessToken })).update({
                        id: existingSubscription.mercadoPagoSubscriptionId,
                        body: { status: 'cancelled' },
                    });
                }
                await prisma.subscription.upsert({
                    where: { userId },
                    update: {
                        plan: 'Free',
                        status: 'active',
                        price: 0,
                        billingCycle: 'monthly',
                        currentPeriodStart: new Date(),
                        currentPeriodEnd: null,
                        mercadoPagoPaymentId: null,
                        mercadoPagoSubscriptionId: null,
                    },
                    create: {
                        userId,
                        plan: 'Free',
                        status: 'active',
                        price: 0,
                        billingCycle: 'monthly',
                        currentPeriodStart: new Date(),
                        currentPeriodEnd: null,
                    },
                });

                return res.status(200).json({
                    message: "Plano gratuito ativado com sucesso",
                    payment: null,
                })
            }

            if (existingSubscription?.status === 'pending' && existingSubscription.plan !== 'Free') {
                return res.status(409).json({
                    message: "Já existe um checkout de assinatura pendente. Selecione o plano gratuito para cancelar e iniciar outro checkout.",
                });
            }

            const PaymentResult = await createPaymentService({
                userId,
                planName,
                billingCycle: isYearly ? 'yearly' : 'monthly',
                transactionAmount,
                description: selectedPlan.description,
                email: user.email,
                payerFirstName,
                payerLastName,
                identificationType,
                identificationNumber,
                recurring,
            })

            if (recurring) {
                if (PaymentResult.type !== 'subscription' || !PaymentResult.id) {
                    throw new Error("O Mercado Pago não retornou uma assinatura válida.");
                }

                await prisma.subscription.upsert({
                    where: { userId },
                    update: {
                        plan: planName,
                        status: 'pending',
                        price: transactionAmount,
                        billingCycle,
                        mercadoPagoSubscriptionId: PaymentResult.id,
                    },
                    create: {
                        userId,
                        plan: planName,
                        status: 'pending',
                        price: transactionAmount,
                        billingCycle,
                        mercadoPagoSubscriptionId: PaymentResult.id,
                    },
                });
            }

            return res.status(201).json({
                message: "Pagamento criado com sucesso",
                payment: PaymentResult,
            })
        } catch (error) {
            console.error('[PaymentController.processPayment]', error);
            return res.status(502).json({ message: 'Não foi possível iniciar o checkout. Tente novamente.' })
        }
    },
}

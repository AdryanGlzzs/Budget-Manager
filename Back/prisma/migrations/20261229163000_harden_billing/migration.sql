ALTER TABLE "Subscription"
ADD COLUMN "mercadoPagoSubscriptionId" TEXT;

CREATE UNIQUE INDEX "Subscription_mercadoPagoSubscriptionId_key"
ON "Subscription"("mercadoPagoSubscriptionId");

ALTER TABLE "Invoice"
ADD COLUMN "mercadoPagoPaymentId" TEXT;

CREATE UNIQUE INDEX "Invoice_mercadoPagoPaymentId_key"
ON "Invoice"("mercadoPagoPaymentId");

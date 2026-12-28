ALTER TABLE "Transaction"
ADD COLUMN "importKey" VARCHAR(500);

CREATE UNIQUE INDEX "Transaction_tenantId_importKey_key"
ON "Transaction"("tenantId", "importKey");

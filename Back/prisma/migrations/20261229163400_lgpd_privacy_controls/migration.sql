CREATE TABLE "PrivacyConsentEvent" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivacyConsentEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "PrivacyConsentEvent_userId_purpose_createdAt_idx"
ON "PrivacyConsentEvent"("userId", "purpose", "createdAt");

ALTER TABLE "PrivacyConsentEvent"
ADD CONSTRAINT "PrivacyConsentEvent_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id")
ON DELETE CASCADE ON UPDATE CASCADE;

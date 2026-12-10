CREATE TABLE "ProviderSettlement" (
  "id" UUID PRIMARY KEY,
  "schoolId" UUID NOT NULL REFERENCES "School"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "provider" VARCHAR(20) NOT NULL,
  "merchantRef" VARCHAR(100) NOT NULL,
  "statementRef" VARCHAR(100) NOT NULL,
  "statementDate" DATE NOT NULL,
  "schoolAmount" DECIMAL(14,2) NOT NULL CHECK ("schoolAmount" >= 0),
  "platformFee" DECIMAL(14,2) NOT NULL CHECK ("platformFee" >= 0),
  "settledAt" DATE,
  "transferRef" VARCHAR(100),
  "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CHECK ("platformFee" + "schoolAmount" > 0),
  CHECK (("settledAt" IS NULL) = ("transferRef" IS NULL)),
  CHECK ("settledAt" >= "statementDate")
);
CREATE UNIQUE INDEX "ProviderSettlement_provider_merchantRef_statementRef_key" ON "ProviderSettlement"("provider","merchantRef","statementRef");
CREATE INDEX "ProviderSettlement_schoolId_statementDate_idx" ON "ProviderSettlement"("schoolId","statementDate");
CREATE INDEX "ProviderSettlement_settledAt_idx" ON "ProviderSettlement"("settledAt");

CREATE TABLE "SchoolMerchantOnboarding" (
  "schoolId" UUID PRIMARY KEY REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "provider" VARCHAR(32) NOT NULL CHECK ("provider" IN ('CASHFREE', 'RAZORPAY')),
  "stage" VARCHAR(32) NOT NULL CHECK ("stage" IN ('DRAFT', 'SUBMITTED', 'VERIFIED', 'NEEDS_ACTION')),
  "merchantRef" VARCHAR(100),
  "updatedAt" TIMESTAMPTZ(6) NOT NULL
);

ALTER TABLE "ProvisioningJob" ADD COLUMN "requestFingerprint" VARCHAR(64);

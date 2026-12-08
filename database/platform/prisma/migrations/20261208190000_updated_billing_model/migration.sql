ALTER TYPE "SubscriptionStatus" ADD VALUE IF NOT EXISTS 'PENDING_PAYMENT';
ALTER TYPE "BillingInterval" ADD VALUE IF NOT EXISTS 'HALF_YEARLY';

ALTER TABLE "SubscriptionPlan"
    ADD COLUMN "halfYearlyPrice" DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD COLUMN "minimumStudentCount" INTEGER NOT NULL DEFAULT 0,
    ALTER COLUMN "storageLimitBytes" DROP NOT NULL;

ALTER TABLE "SchoolSubscription"
    ADD COLUMN "quotedPrice" DECIMAL(12,2);

INSERT INTO "SubscriptionPlan" (
    "id", "code", "name", "monthlyPrice", "halfYearlyPrice", "annualPrice",
    "trialDays", "minimumStudentCount", "studentLimit", "storageLimitBytes", "isActive",
    "createdAt", "updatedAt"
)
VALUES
    (gen_random_uuid(), 'BASIC', 'Basic', 999, 5499, 10999, 0, 0, 300, NULL, true, NOW(), NOW()),
    (gen_random_uuid(), 'STANDARD', 'Standard', 1499, 8499, 16999, 0, 301, 500, NULL, true, NOW(), NOW()),
    (gen_random_uuid(), 'PREMIUM', 'Premium', 2499, 14499, 28999, 0, 501, 1000, NULL, true, NOW(), NOW())
ON CONFLICT ("code") DO UPDATE SET
    "name" = EXCLUDED."name",
    "monthlyPrice" = EXCLUDED."monthlyPrice",
    "halfYearlyPrice" = EXCLUDED."halfYearlyPrice",
    "annualPrice" = EXCLUDED."annualPrice",
    "minimumStudentCount" = EXCLUDED."minimumStudentCount",
    "studentLimit" = EXCLUDED."studentLimit",
    "isActive" = EXCLUDED."isActive",
    "updatedAt" = NOW();

INSERT INTO "PlatformConfig" ("key", "value", "updatedAt")
VALUES (
    'commercial-pricing',
    '{
      "currency": "INR",
      "pricingStatus": "PROPOSED_PILOT_PRICING",
      "schoolPricesExcludeTax": true,
      "parentAnnualFee": 20,
      "teacherAnnualFee": 0,
      "schoolOnboardingFee": 1999,
      "suggestedPilotWaivers": 3,
      "standardWebsiteIncluded": true,
      "customDomainPricing": "AT_ACTUAL_COST",
      "messagingPricing": "USAGE_BASED",
      "premiumWebsitePricing": "QUOTE_BY_SCOPE",
      "extraStorageAndIntegrations": "OPTIONAL_ADD_ONS",
      "paymentConvenienceFee": {
        "minimum": 20,
        "percentage": null,
        "maximum": null,
        "status": "NOT_FINALIZED_OR_APPROVED",
        "illustrativePercentage": 1
      },
      "paymentCollectionStatus": "PROVIDER_APPROVAL_REQUIRED",
      "parentCollectionMethod": "NOT_DECIDED"
    }'::jsonb,
    NOW()
)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "Permission" ("id", "code", "description")
VALUES (gen_random_uuid(), 'school:billing:read', 'View this school subscription and proposed pricing terms.')
ON CONFLICT ("code") DO UPDATE
SET "description" = EXCLUDED."description";

INSERT INTO "RolePermission" ("roleId", "permissionId")
SELECT role."id", permission."id"
FROM "SchoolRole" AS role
JOIN "Permission" AS permission ON permission."code" = 'school:billing:read'
WHERE role."code" = 'SCHOOL_ADMIN'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;

CREATE TYPE "ScheduledReportFrequency" AS ENUM ('WEEKLY', 'MONTHLY');
CREATE TYPE "ScheduledReportRunStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED');

CREATE TABLE "ScheduledReport" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "frequency" "ScheduledReportFrequency" NOT NULL,
    "reportPeriodDays" INTEGER NOT NULL DEFAULT 30,
    "dayOfWeek" INTEGER,
    "dayOfMonth" INTEGER,
    "timeOfDay" VARCHAR(5) NOT NULL,
    "timezone" VARCHAR(64) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "nextRunAt" TIMESTAMPTZ(6) NOT NULL,
    "lastRunAt" TIMESTAMPTZ(6),
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "ScheduledReport_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ScheduledReport_period_days_check" CHECK ("reportPeriodDays" IN (7, 30, 90)),
    CONSTRAINT "ScheduledReport_weekday_check" CHECK ("dayOfWeek" IS NULL OR "dayOfWeek" BETWEEN 0 AND 6),
    CONSTRAINT "ScheduledReport_monthday_check" CHECK ("dayOfMonth" IS NULL OR "dayOfMonth" BETWEEN 1 AND 28),
    CONSTRAINT "ScheduledReport_frequency_fields_check" CHECK (
      ("frequency" = 'WEEKLY' AND "dayOfWeek" IS NOT NULL AND "dayOfMonth" IS NULL)
      OR ("frequency" = 'MONTHLY' AND "dayOfMonth" IS NOT NULL AND "dayOfWeek" IS NULL)
    ),
    CONSTRAINT "ScheduledReport_time_format_check" CHECK ("timeOfDay" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
    CONSTRAINT "ScheduledReport_timezone_not_empty_check" CHECK (length(trim("timezone")) > 0)
);

CREATE TABLE "ScheduledReportRun" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "scheduledReportId" UUID NOT NULL,
    "status" "ScheduledReportRunStatus" NOT NULL DEFAULT 'QUEUED',
    "periodStart" DATE NOT NULL,
    "periodEnd" DATE NOT NULL,
    "fileName" VARCHAR(255),
    "csvContent" TEXT,
    "errorCode" VARCHAR(80),
    "errorMessage" VARCHAR(500),
    "queuedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMPTZ(6),
    "completedAt" TIMESTAMPTZ(6),
    CONSTRAINT "ScheduledReportRun_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ScheduledReportRun_period_check" CHECK ("periodStart" <= "periodEnd"),
    CONSTRAINT "ScheduledReportRun_scheduledReportId_fkey"
      FOREIGN KEY ("scheduledReportId") REFERENCES "ScheduledReport"("id")
      ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "ScheduledReport_isActive_nextRunAt_idx" ON "ScheduledReport"("isActive", "nextRunAt");
CREATE INDEX "ScheduledReport_createdBy_createdAt_idx" ON "ScheduledReport"("createdBy", "createdAt");
CREATE INDEX "ScheduledReportRun_scheduledReportId_queuedAt_idx" ON "ScheduledReportRun"("scheduledReportId", "queuedAt");
CREATE INDEX "ScheduledReportRun_status_queuedAt_idx" ON "ScheduledReportRun"("status", "queuedAt");

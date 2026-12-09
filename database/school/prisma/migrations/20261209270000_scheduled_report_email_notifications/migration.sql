CREATE TYPE "ScheduledReportEmailStatus" AS ENUM ('NOT_REQUESTED', 'PENDING', 'SENT', 'FAILED');

ALTER TABLE "ScheduledReport"
  ADD COLUMN "emailDeliveryEnabled" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "ScheduledReportRun"
  ADD COLUMN "emailStatus" "ScheduledReportEmailStatus" NOT NULL DEFAULT 'NOT_REQUESTED',
  ADD COLUMN "emailAttempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "nextEmailAttemptAt" TIMESTAMPTZ(6),
  ADD COLUMN "emailSentAt" TIMESTAMPTZ(6),
  ADD COLUMN "emailErrorCode" VARCHAR(80),
  ADD CONSTRAINT "ScheduledReportRun_emailAttempts_check" CHECK ("emailAttempts" >= 0);

CREATE INDEX "ScheduledReportRun_emailStatus_nextEmailAttemptAt_idx"
  ON "ScheduledReportRun"("emailStatus", "nextEmailAttemptAt");

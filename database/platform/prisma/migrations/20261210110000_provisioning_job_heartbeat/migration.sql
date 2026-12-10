ALTER TABLE "ProvisioningJob"
ADD COLUMN "heartbeatAt" TIMESTAMPTZ(6);

CREATE INDEX "ProvisioningJob_status_heartbeatAt_idx"
ON "ProvisioningJob"("status", "heartbeatAt");

ALTER TABLE "PlatformSupportTicket"
 ADD COLUMN "priority" VARCHAR(16) NOT NULL DEFAULT 'NORMAL',
 ADD COLUMN "assigneeId" UUID,
 ADD COLUMN "replies" JSONB NOT NULL DEFAULT '[]',
 ADD COLUMN "updatedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
CREATE TABLE "PlatformNotificationDelivery" (
 "id" UUID NOT NULL PRIMARY KEY, "schoolId" UUID NOT NULL,
 "title" VARCHAR(160) NOT NULL, "body" VARCHAR(500) NOT NULL,
 "status" VARCHAR(20) NOT NULL DEFAULT 'PENDING', "recipientCount" INTEGER NOT NULL DEFAULT 0,
 "errorCode" VARCHAR(80), "createdBy" UUID NOT NULL,
 "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "deliveredAt" TIMESTAMPTZ(6)
);
CREATE INDEX "PlatformNotificationDelivery_schoolId_createdAt_idx" ON "PlatformNotificationDelivery"("schoolId", "createdAt");

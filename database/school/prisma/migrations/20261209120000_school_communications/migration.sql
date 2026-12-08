CREATE TYPE "AnnouncementAudience" AS ENUM ('SCHOOL', 'SECTION');
CREATE TYPE "SchoolAnnouncementStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');
CREATE TYPE "SchoolCalendarEventType" AS ENUM ('HOLIDAY', 'SCHOOL_EVENT', 'EXAM', 'MEETING', 'OTHER');
CREATE TYPE "SchoolCalendarEventStatus" AS ENUM ('SCHEDULED', 'CANCELLED');
CREATE TYPE "CommunicationThreadStatus" AS ENUM ('OPEN', 'CLOSED');

CREATE TABLE "SchoolAnnouncement" (
    "id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "body" TEXT NOT NULL,
    "audience" "AnnouncementAudience" NOT NULL,
    "sectionId" UUID,
    "status" "SchoolAnnouncementStatus" NOT NULL DEFAULT 'DRAFT',
    "createdBy" UUID NOT NULL,
    "publishedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "SchoolAnnouncement_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SchoolCalendarEvent" (
    "id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "description" VARCHAR(2000),
    "eventType" "SchoolCalendarEventType" NOT NULL,
    "sectionId" UUID,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "startTime" VARCHAR(5),
    "endTime" VARCHAR(5),
    "isAllDay" BOOLEAN NOT NULL DEFAULT true,
    "status" "SchoolCalendarEventStatus" NOT NULL DEFAULT 'SCHEDULED',
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "SchoolCalendarEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CommunicationThread" (
    "id" UUID NOT NULL,
    "guardianId" UUID NOT NULL,
    "parentUserId" UUID NOT NULL,
    "subject" VARCHAR(160) NOT NULL,
    "status" "CommunicationThreadStatus" NOT NULL DEFAULT 'OPEN',
    "lastMessageAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "CommunicationThread_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CommunicationMessage" (
    "id" UUID NOT NULL,
    "threadId" UUID NOT NULL,
    "senderId" UUID NOT NULL,
    "body" VARCHAR(4000) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CommunicationMessage_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SchoolNotification" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "dedupeKey" VARCHAR(200) NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "body" VARCHAR(500) NOT NULL,
    "target" VARCHAR(240) NOT NULL,
    "readAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SchoolNotification_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "SchoolAnnouncement_status_publishedAt_idx" ON "SchoolAnnouncement"("status", "publishedAt");
CREATE INDEX "SchoolAnnouncement_sectionId_status_publishedAt_idx" ON "SchoolAnnouncement"("sectionId", "status", "publishedAt");
CREATE INDEX "SchoolCalendarEvent_status_startDate_endDate_idx" ON "SchoolCalendarEvent"("status", "startDate", "endDate");
CREATE INDEX "SchoolCalendarEvent_sectionId_status_startDate_idx" ON "SchoolCalendarEvent"("sectionId", "status", "startDate");
CREATE INDEX "CommunicationThread_parentUserId_status_lastMessageAt_idx" ON "CommunicationThread"("parentUserId", "status", "lastMessageAt");
CREATE INDEX "CommunicationThread_guardianId_lastMessageAt_idx" ON "CommunicationThread"("guardianId", "lastMessageAt");
CREATE INDEX "CommunicationMessage_threadId_createdAt_idx" ON "CommunicationMessage"("threadId", "createdAt");
CREATE UNIQUE INDEX "SchoolNotification_userId_dedupeKey_key" ON "SchoolNotification"("userId", "dedupeKey");
CREATE INDEX "SchoolNotification_userId_readAt_createdAt_idx" ON "SchoolNotification"("userId", "readAt", "createdAt");

ALTER TABLE "SchoolAnnouncement" ADD CONSTRAINT "SchoolAnnouncement_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SchoolCalendarEvent" ADD CONSTRAINT "SchoolCalendarEvent_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CommunicationThread" ADD CONSTRAINT "CommunicationThread_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "Guardian"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CommunicationMessage" ADD CONSTRAINT "CommunicationMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "CommunicationThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

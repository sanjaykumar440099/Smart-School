CREATE TYPE "StudentLeaveRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "PortalGuardianAccount" (
    "id" UUID NOT NULL,
    "guardianId" UUID NOT NULL,
    "platformUserId" UUID NOT NULL,
    "linkedBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PortalGuardianAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "StudentLeaveRequest" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "requestedByUserId" UUID NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "reason" VARCHAR(1000) NOT NULL,
    "status" "StudentLeaveRequestStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedByUserId" UUID,
    "reviewedAt" TIMESTAMPTZ(6),
    "reviewNote" VARCHAR(1000),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "StudentLeaveRequest_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PortalGuardianAccount_guardianId_platformUserId_key" ON "PortalGuardianAccount"("guardianId", "platformUserId");
CREATE INDEX "PortalGuardianAccount_platformUserId_createdAt_idx" ON "PortalGuardianAccount"("platformUserId", "createdAt");
CREATE INDEX "StudentLeaveRequest_studentId_status_fromDate_idx" ON "StudentLeaveRequest"("studentId", "status", "fromDate");
CREATE INDEX "StudentLeaveRequest_status_createdAt_idx" ON "StudentLeaveRequest"("status", "createdAt");
CREATE INDEX "StudentLeaveRequest_requestedByUserId_createdAt_idx" ON "StudentLeaveRequest"("requestedByUserId", "createdAt");

ALTER TABLE "PortalGuardianAccount" ADD CONSTRAINT "PortalGuardianAccount_guardianId_fkey" FOREIGN KEY ("guardianId") REFERENCES "Guardian"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "StudentLeaveRequest" ADD CONSTRAINT "StudentLeaveRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

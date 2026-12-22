ALTER TABLE "Student" ADD COLUMN "aadhaarAvailable" BOOLEAN;
CREATE TABLE "AdmissionCase" (
 "id" UUID PRIMARY KEY, "source" VARCHAR(10) NOT NULL,
 "name" VARCHAR(160) NOT NULL, "phone" VARCHAR(24) NOT NULL,
 "email" VARCHAR(320) NOT NULL, "message" TEXT NOT NULL,
 "status" VARCHAR(20) NOT NULL DEFAULT 'NEW', "remarks" TEXT NOT NULL DEFAULT '',
 "followUp" DATE, "studentId" UUID,
 "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMPTZ(6) NOT NULL,
 CONSTRAINT "AdmissionCase_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "AdmissionCase_studentId_key" ON "AdmissionCase"("studentId");
CREATE INDEX "AdmissionCase_status_followUp_idx" ON "AdmissionCase"("status","followUp");

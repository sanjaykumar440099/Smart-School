ALTER TABLE "StudentEnrollment" ADD COLUMN "rollNumber" VARCHAR(40);
CREATE UNIQUE INDEX "StudentEnrollment_academicYearId_sectionId_rollNumber_key" ON "StudentEnrollment" ("academicYearId","sectionId","rollNumber");
CREATE TABLE "ResultSettings" ("id" INTEGER PRIMARY KEY DEFAULT 1,"config" JSONB NOT NULL,"updatedAt" TIMESTAMPTZ NOT NULL);
CREATE TABLE "ReportDecision" (
 "examinationId" UUID NOT NULL REFERENCES "Examination"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "studentId" UUID NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
 "withheld" BOOLEAN NOT NULL DEFAULT FALSE,"outcome" TEXT,"teacherRemark" TEXT,"principalRemark" TEXT,
 "classRank" INTEGER,"sectionRank" INTEGER,"nextClass" TEXT,"nextSession" DATE,PRIMARY KEY ("examinationId","studentId")
);
CREATE TABLE "ReportVerification" ("tokenHash" TEXT PRIMARY KEY,"reference" TEXT NOT NULL,"examinationId" UUID NOT NULL,"studentId" UUID NOT NULL,"issuedAt" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,"revoked" BOOLEAN NOT NULL DEFAULT FALSE);
CREATE INDEX "ReportVerification_examinationId_studentId_idx" ON "ReportVerification"("examinationId","studentId");

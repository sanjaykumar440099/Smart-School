CREATE TYPE "ExaminationType" AS ENUM ('UNIT_TEST', 'MID_TERM', 'FINAL', 'PRACTICAL', 'OTHER');
CREATE TYPE "ExaminationStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'MARKS_ENTRY', 'COMPLETED');
CREATE TYPE "ExamMarkStatus" AS ENUM ('SCORED', 'ABSENT', 'EXCUSED');

CREATE TABLE "Examination" (
    "id" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "type" "ExaminationType" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "status" "ExaminationStatus" NOT NULL DEFAULT 'DRAFT',
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "Examination_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExamSchedule" (
    "id" UUID NOT NULL,
    "examinationId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "examDate" DATE NOT NULL,
    "startTime" VARCHAR(5) NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "maximumMarks" DECIMAL(7,2) NOT NULL,
    "passingMarks" DECIMAL(7,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "ExamSchedule_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExaminationMark" (
    "id" UUID NOT NULL,
    "scheduleId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "marks" DECIMAL(7,2),
    "status" "ExamMarkStatus" NOT NULL DEFAULT 'SCORED',
    "note" VARCHAR(300),
    "enteredBy" UUID NOT NULL,
    "enteredAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "ExaminationMark_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ExaminationGradeBand" (
    "id" UUID NOT NULL,
    "examinationId" UUID NOT NULL,
    "grade" VARCHAR(12) NOT NULL,
    "minimumPercent" DECIMAL(5,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ExaminationGradeBand_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "Examination_academicYearId_name_key" ON "Examination"("academicYearId", "name");
CREATE INDEX "Examination_academicYearId_status_startDate_idx" ON "Examination"("academicYearId", "status", "startDate");
CREATE UNIQUE INDEX "ExamSchedule_examinationId_sectionId_subjectId_key" ON "ExamSchedule"("examinationId", "sectionId", "subjectId");
CREATE INDEX "ExamSchedule_sectionId_examDate_startTime_idx" ON "ExamSchedule"("sectionId", "examDate", "startTime");
CREATE INDEX "ExamSchedule_examinationId_examDate_idx" ON "ExamSchedule"("examinationId", "examDate");
CREATE UNIQUE INDEX "ExaminationMark_scheduleId_studentId_key" ON "ExaminationMark"("scheduleId", "studentId");
CREATE INDEX "ExaminationMark_studentId_scheduleId_idx" ON "ExaminationMark"("studentId", "scheduleId");
CREATE UNIQUE INDEX "ExaminationGradeBand_examinationId_grade_key" ON "ExaminationGradeBand"("examinationId", "grade");
CREATE UNIQUE INDEX "ExaminationGradeBand_examinationId_minimumPercent_key" ON "ExaminationGradeBand"("examinationId", "minimumPercent");
CREATE INDEX "ExaminationGradeBand_examinationId_minimumPercent_idx" ON "ExaminationGradeBand"("examinationId", "minimumPercent");

ALTER TABLE "Examination" ADD CONSTRAINT "Examination_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExamSchedule" ADD CONSTRAINT "ExamSchedule_examinationId_fkey" FOREIGN KEY ("examinationId") REFERENCES "Examination"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExamSchedule" ADD CONSTRAINT "ExamSchedule_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExamSchedule" ADD CONSTRAINT "ExamSchedule_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ExaminationMark" ADD CONSTRAINT "ExaminationMark_scheduleId_fkey" FOREIGN KEY ("scheduleId") REFERENCES "ExamSchedule"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExaminationMark" ADD CONSTRAINT "ExaminationMark_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ExaminationGradeBand" ADD CONSTRAINT "ExaminationGradeBand_examinationId_fkey" FOREIGN KEY ("examinationId") REFERENCES "Examination"("id") ON DELETE CASCADE ON UPDATE CASCADE;

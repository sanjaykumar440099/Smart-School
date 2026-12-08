CREATE TYPE "LearningTaskType" AS ENUM ('HOMEWORK', 'ASSIGNMENT', 'PROJECT', 'READING');
CREATE TYPE "LearningTaskStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED');
CREATE TYPE "LearningSubmissionStatus" AS ENUM ('PENDING', 'SUBMITTED', 'LATE', 'MISSING', 'EXCUSED');

CREATE TABLE "LearningTask" (
    "id" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "instructions" TEXT NOT NULL,
    "type" "LearningTaskType" NOT NULL DEFAULT 'HOMEWORK',
    "dueDate" DATE NOT NULL,
    "maximumScore" DECIMAL(7,2),
    "status" "LearningTaskStatus" NOT NULL DEFAULT 'DRAFT',
    "assignedBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "LearningTask_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LearningSubmission" (
    "id" UUID NOT NULL,
    "taskId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "status" "LearningSubmissionStatus" NOT NULL DEFAULT 'PENDING',
    "answerText" TEXT,
    "submittedAt" TIMESTAMPTZ(6),
    "score" DECIMAL(7,2),
    "feedback" VARCHAR(3000),
    "reviewedBy" UUID,
    "reviewedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "LearningSubmission_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LearningMaterial" (
    "id" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "subjectId" UUID,
    "title" VARCHAR(160) NOT NULL,
    "description" VARCHAR(1000),
    "resourceUrl" VARCHAR(2048) NOT NULL,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "LearningMaterial_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "LearningTask_academicYearId_sectionId_status_dueDate_idx" ON "LearningTask"("academicYearId", "sectionId", "status", "dueDate");
CREATE INDEX "LearningTask_subjectId_dueDate_idx" ON "LearningTask"("subjectId", "dueDate");
CREATE UNIQUE INDEX "LearningSubmission_taskId_studentId_key" ON "LearningSubmission"("taskId", "studentId");
CREATE INDEX "LearningSubmission_studentId_status_updatedAt_idx" ON "LearningSubmission"("studentId", "status", "updatedAt");
CREATE INDEX "LearningSubmission_taskId_status_idx" ON "LearningSubmission"("taskId", "status");
CREATE INDEX "LearningMaterial_academicYearId_sectionId_isArchived_createdAt_idx" ON "LearningMaterial"("academicYearId", "sectionId", "isArchived", "createdAt");
CREATE INDEX "LearningMaterial_subjectId_isArchived_idx" ON "LearningMaterial"("subjectId", "isArchived");

ALTER TABLE "LearningTask" ADD CONSTRAINT "LearningTask_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LearningTask" ADD CONSTRAINT "LearningTask_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LearningTask" ADD CONSTRAINT "LearningTask_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LearningSubmission" ADD CONSTRAINT "LearningSubmission_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "LearningTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LearningSubmission" ADD CONSTRAINT "LearningSubmission_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "LearningMaterial" ADD CONSTRAINT "LearningMaterial_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CreateEnum
CREATE TYPE "PeriodKind" AS ENUM ('ASSEMBLY', 'TEACHING', 'SHORT_BREAK', 'LUNCH_BREAK', 'SPORTS', 'ACTIVITY', 'FREE_PERIOD', 'OTHER');

-- CreateEnum
CREATE TYPE "TimetableStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ScheduleChange" AS ENUM ('CANCELLED', 'SPECIAL_CLASS', 'RESCHEDULED', 'EXAM', 'HALF_DAY', 'ACTIVITY');

-- CreateTable
CREATE TABLE "SchoolRoutine" (
    "id" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "startTime" VARCHAR(5) NOT NULL,
    "endTime" VARCHAR(5) NOT NULL,
    "workingDays" INTEGER[],
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" UUID NOT NULL,
    "updatedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolRoutine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolPeriod" (
    "id" UUID NOT NULL,
    "routineId" UUID NOT NULL,
    "dayOfWeek" INTEGER,
    "displayOrder" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "type" "PeriodKind" NOT NULL,
    "startTime" VARCHAR(5) NOT NULL,
    "endTime" VARCHAR(5) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolTimetable" (
    "id" UUID NOT NULL,
    "routineId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "version" INTEGER NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "effectiveTo" DATE NOT NULL,
    "status" "TimetableStatus" NOT NULL DEFAULT 'DRAFT',
    "publishedAt" TIMESTAMP(3),
    "publishedBy" UUID,
    "archivedAt" TIMESTAMP(3),
    "createdBy" UUID NOT NULL,
    "updatedBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolTimetable_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolTimetableEntry" (
    "id" UUID NOT NULL,
    "timetableId" UUID NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "periodId" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "room" VARCHAR(60),
    "remarks" VARCHAR(300),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolTimetableEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolTimetableSubstitution" (
    "id" UUID NOT NULL,
    "entryId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "substituteTeacherId" UUID NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "assignedBy" UUID NOT NULL,
    "cancelledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolTimetableSubstitution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolTimetableException" (
    "id" UUID NOT NULL,
    "entryId" UUID NOT NULL,
    "date" DATE NOT NULL,
    "type" "ScheduleChange" NOT NULL,
    "startTime" VARCHAR(5),
    "endTime" VARCHAR(5),
    "reason" VARCHAR(300) NOT NULL,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SchoolTimetableException_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SchoolRoutine_academicYearId_name_key" ON "SchoolRoutine"("academicYearId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolPeriod_routineId_dayOfWeek_displayOrder_key" ON "SchoolPeriod"("routineId", "dayOfWeek", "displayOrder");

-- CreateIndex
CREATE INDEX "SchoolTimetable_status_effectiveFrom_effectiveTo_idx" ON "SchoolTimetable"("status", "effectiveFrom", "effectiveTo");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolTimetable_sectionId_version_key" ON "SchoolTimetable"("sectionId", "version");

-- CreateIndex
CREATE INDEX "SchoolTimetableEntry_assignmentId_idx" ON "SchoolTimetableEntry"("assignmentId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolTimetableEntry_timetableId_dayOfWeek_periodId_key" ON "SchoolTimetableEntry"("timetableId", "dayOfWeek", "periodId");

-- CreateIndex
CREATE INDEX "SchoolTimetableSubstitution_substituteTeacherId_date_idx" ON "SchoolTimetableSubstitution"("substituteTeacherId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolTimetableSubstitution_entryId_date_key" ON "SchoolTimetableSubstitution"("entryId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolTimetableException_entryId_date_key" ON "SchoolTimetableException"("entryId", "date");

-- AddForeignKey
ALTER TABLE "SchoolRoutine" ADD CONSTRAINT "SchoolRoutine_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolPeriod" ADD CONSTRAINT "SchoolPeriod_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "SchoolRoutine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolTimetable" ADD CONSTRAINT "SchoolTimetable_routineId_fkey" FOREIGN KEY ("routineId") REFERENCES "SchoolRoutine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolTimetable" ADD CONSTRAINT "SchoolTimetable_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolTimetableEntry" ADD CONSTRAINT "SchoolTimetableEntry_timetableId_fkey" FOREIGN KEY ("timetableId") REFERENCES "SchoolTimetable"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolTimetableEntry" ADD CONSTRAINT "SchoolTimetableEntry_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "SchoolPeriod"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolTimetableEntry" ADD CONSTRAINT "SchoolTimetableEntry_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "StaffSubjectAssignment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolTimetableSubstitution" ADD CONSTRAINT "SchoolTimetableSubstitution_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "SchoolTimetableEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolTimetableSubstitution" ADD CONSTRAINT "SchoolTimetableSubstitution_substituteTeacherId_fkey" FOREIGN KEY ("substituteTeacherId") REFERENCES "StaffMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SchoolTimetableException" ADD CONSTRAINT "SchoolTimetableException_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "SchoolTimetableEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SchoolRoutine" ADD CHECK ("startTime"<"endTime" AND "effectiveFrom"<="effectiveTo" AND cardinality("workingDays")>0 AND "workingDays" <@ ARRAY[1,2,3,4,5,6,7]);
ALTER TABLE "SchoolPeriod" ADD CHECK ("displayOrder">0 AND "dayOfWeek" BETWEEN 1 AND 7 AND "startTime"<"endTime");
CREATE UNIQUE INDEX "SchoolPeriod_default_order" ON "SchoolPeriod" ("routineId","displayOrder") WHERE "dayOfWeek" IS NULL;
ALTER TABLE "SchoolTimetable" ADD CHECK ("version">0 AND "effectiveFrom"<="effectiveTo");
ALTER TABLE "SchoolTimetableEntry" ADD CHECK ("dayOfWeek" BETWEEN 1 AND 7);
ALTER TABLE "SchoolTimetableException" ADD CHECK (("startTime" IS NULL AND "endTime" IS NULL) OR ("startTime" IS NOT NULL AND "endTime" IS NOT NULL AND "startTime"<"endTime"));

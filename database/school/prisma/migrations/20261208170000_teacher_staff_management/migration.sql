-- CreateEnum
CREATE TYPE "StaffType" AS ENUM ('TEACHING', 'NON_TEACHING');

-- CreateEnum
CREATE TYPE "StaffStatus" AS ENUM ('ACTIVE', 'ON_LEAVE', 'INACTIVE', 'RESIGNED');

-- CreateTable
CREATE TABLE "StaffMember" (
    "id" UUID NOT NULL,
    "employeeNumber" VARCHAR(40) NOT NULL,
    "firstName" VARCHAR(80) NOT NULL,
    "middleName" VARCHAR(80),
    "lastName" VARCHAR(80) NOT NULL,
    "email" VARCHAR(320),
    "phone" VARCHAR(24) NOT NULL,
    "type" "StaffType" NOT NULL,
    "designation" VARCHAR(120) NOT NULL,
    "department" VARCHAR(120),
    "dateOfJoining" DATE NOT NULL,
    "status" "StaffStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "StaffMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Subject" (
    "id" UUID NOT NULL,
    "code" VARCHAR(24) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Subject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffSubjectAssignment" (
    "id" UUID NOT NULL,
    "staffMemberId" UUID NOT NULL,
    "subjectId" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffSubjectAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "StaffMember_employeeNumber_key" ON "StaffMember"("employeeNumber");

-- CreateIndex
CREATE UNIQUE INDEX "StaffMember_email_key" ON "StaffMember"("email");

-- CreateIndex
CREATE INDEX "StaffMember_type_status_lastName_firstName_idx" ON "StaffMember"("type", "status", "lastName", "firstName");

-- CreateIndex
CREATE INDEX "StaffMember_lastName_firstName_idx" ON "StaffMember"("lastName", "firstName");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_code_key" ON "Subject"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Subject_name_key" ON "Subject"("name");

-- CreateIndex
CREATE INDEX "StaffSubjectAssignment_academicYearId_sectionId_subjectId_idx" ON "StaffSubjectAssignment"("academicYearId", "sectionId", "subjectId");

-- CreateIndex
CREATE UNIQUE INDEX "StaffSubjectAssignment_staffMemberId_subjectId_academicYear_key" ON "StaffSubjectAssignment"("staffMemberId", "subjectId", "academicYearId", "sectionId");

-- AddForeignKey
ALTER TABLE "StaffSubjectAssignment" ADD CONSTRAINT "StaffSubjectAssignment_staffMemberId_fkey" FOREIGN KEY ("staffMemberId") REFERENCES "StaffMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffSubjectAssignment" ADD CONSTRAINT "StaffSubjectAssignment_subjectId_fkey" FOREIGN KEY ("subjectId") REFERENCES "Subject"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffSubjectAssignment" ADD CONSTRAINT "StaffSubjectAssignment_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffSubjectAssignment" ADD CONSTRAINT "StaffSubjectAssignment_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

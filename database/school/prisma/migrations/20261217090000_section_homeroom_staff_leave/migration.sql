-- CreateEnum
CREATE TYPE "StaffLeaveStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "SectionHomeroom" (
    "id" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "sectionId" UUID NOT NULL,
    "staffMemberId" UUID NOT NULL,
    "room" VARCHAR(80) NOT NULL,

    CONSTRAINT "SectionHomeroom_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StaffLeaveRequest" (
    "id" UUID NOT NULL,
    "staffMemberId" UUID NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "status" "StaffLeaveStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedByUserId" UUID,
    "reviewedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StaffLeaveRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SectionHomeroom_academicYearId_sectionId_key" ON "SectionHomeroom"("academicYearId", "sectionId");

-- CreateIndex
CREATE UNIQUE INDEX "SectionHomeroom_academicYearId_room_key" ON "SectionHomeroom"("academicYearId", "room");

-- CreateIndex
CREATE UNIQUE INDEX "StaffLeaveRequest_staffMemberId_fromDate_toDate_key" ON "StaffLeaveRequest"("staffMemberId", "fromDate", "toDate");

-- AddForeignKey
ALTER TABLE "SectionHomeroom" ADD CONSTRAINT "SectionHomeroom_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SectionHomeroom" ADD CONSTRAINT "SectionHomeroom_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SectionHomeroom" ADD CONSTRAINT "SectionHomeroom_staffMemberId_fkey" FOREIGN KEY ("staffMemberId") REFERENCES "StaffMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffLeaveRequest" ADD CONSTRAINT "StaffLeaveRequest_staffMemberId_fkey" FOREIGN KEY ("staffMemberId") REFERENCES "StaffMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "SchoolMembership" ADD COLUMN "teacherStaffId" UUID;
CREATE UNIQUE INDEX "SchoolMembership_schoolId_teacherStaffId_key" ON "SchoolMembership" ("schoolId","teacherStaffId");

-- AlterTable
ALTER TABLE "RefreshToken" ADD COLUMN     "schoolId" UUID;

-- CreateIndex
CREATE INDEX "RefreshToken_schoolId_expiresAt_idx" ON "RefreshToken"("schoolId", "expiresAt");

-- AddForeignKey
ALTER TABLE "RefreshToken" ADD CONSTRAINT "RefreshToken_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

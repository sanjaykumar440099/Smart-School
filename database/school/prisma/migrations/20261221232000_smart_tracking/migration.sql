ALTER TABLE "StaffMember" ADD COLUMN "transportUserId" UUID;
CREATE UNIQUE INDEX "StaffMember_transportUserId_key" ON "StaffMember"("transportUserId");
ALTER TABLE "TripFix" ADD COLUMN "measuredAt" TIMESTAMPTZ(3), ADD COLUMN "accuracy" DOUBLE PRECISION, ADD COLUMN "heading" DOUBLE PRECISION;
CREATE UNIQUE INDEX "TripFix_tripId_measuredAt_key" ON "TripFix"("tripId","measuredAt");
ALTER TABLE "TransportRoute" ADD COLUMN "approvedPath" TEXT;

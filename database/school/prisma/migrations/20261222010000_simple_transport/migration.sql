ALTER TABLE "SchoolDatabaseMetadata" ADD COLUMN "campusLat" DOUBLE PRECISION, ADD COLUMN "campusLng" DOUBLE PRECISION;
ALTER TABLE "TransportVehicle" ADD COLUMN "busNumber" VARCHAR(32), ADD COLUMN remarks VARCHAR(500), ADD COLUMN photo TEXT, ADD COLUMN "assignedDriverId" UUID REFERENCES "TransportDriver"(id);
UPDATE "TransportVehicle" v SET "assignedDriverId"=r."driverId" FROM "TransportRoute" r WHERE r."vehicleId"=v.id;
UPDATE "TransportVehicle" SET "busNumber"="registrationNumber";
CREATE UNIQUE INDEX "TransportVehicle_busNumber_key" ON "TransportVehicle"("busNumber");
CREATE UNIQUE INDEX "TransportVehicle_assignedDriverId_key" ON "TransportVehicle"("assignedDriverId");
ALTER TABLE "TransportDriver" ADD COLUMN address VARCHAR(500), ADD COLUMN emergency VARCHAR(24), ADD COLUMN photo TEXT;
ALTER TABLE "TransportStop" ADD COLUMN archived BOOLEAN NOT NULL DEFAULT FALSE;
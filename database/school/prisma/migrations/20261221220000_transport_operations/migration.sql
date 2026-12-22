-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "TransportVehicleType" ADD VALUE 'MINI_BUS';
ALTER TYPE "TransportVehicleType" ADD VALUE 'CAR';

-- AlterEnum
ALTER TYPE "TransportVehicleStatus" ADD VALUE 'INACTIVE';

-- AlterTable
ALTER TABLE "TransportVehicle" ADD COLUMN     "fitnessExpiry" DATE,
ADD COLUMN     "fuelType" TEXT,
ADD COLUMN     "insuranceExpiry" DATE,
ADD COLUMN     "name" TEXT,
ADD COLUMN     "odometer" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "permitExpiry" DATE;

-- AlterTable
ALTER TABLE "TransportDriver" ADD COLUMN     "staffId" UUID;

-- AlterTable
ALTER TABLE "TransportRoute" ADD COLUMN     "conductorId" UUID,
ADD COLUMN     "distanceKm" DOUBLE PRECISION,
ADD COLUMN     "minutes" INTEGER,
ADD COLUMN     "monthlyFee" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "TransportStop" ADD COLUMN     "dropTime" TEXT,
ADD COLUMN     "lat" DOUBLE PRECISION,
ADD COLUMN     "lng" DOUBLE PRECISION,
ADD COLUMN     "monthlyFee" INTEGER;

-- CreateTable
CREATE TABLE "StaffRide" (
    "id" UUID NOT NULL,
    "staffId" UUID NOT NULL,
    "routeId" UUID NOT NULL,
    "stopId" UUID NOT NULL,
    "yearId" UUID NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "StaffRide_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportTrip" (
    "id" UUID NOT NULL,
    "routeId" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "conductorId" UUID,
    "day" DATE NOT NULL,
    "direction" TEXT NOT NULL,
    "start" TEXT NOT NULL,
    "end" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "startedAt" TIMESTAMPTZ(6),
    "endedAt" TIMESTAMPTZ(6),
    "note" TEXT,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "TransportTrip_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripRider" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "studentId" UUID,
    "staffId" UUID,
    "stop" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "boardedAt" TIMESTAMPTZ(6),
    "droppedAt" TIMESTAMPTZ(6),
    "recordedBy" UUID,

    CONSTRAINT "TripRider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TripFix" (
    "id" UUID NOT NULL,
    "tripId" UUID NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "speed" INTEGER NOT NULL,
    "simulated" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TripFix_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RideRequest" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "reply" TEXT,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "RideRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FleetRecord" (
    "id" UUID NOT NULL,
    "vehicleId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "label" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "quantity" DECIMAL(10,2),
    "odometer" INTEGER,
    "expiry" DATE,
    "status" TEXT NOT NULL DEFAULT 'RECORDED',
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "FleetRecord_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "StaffRide_routeId_yearId_idx" ON "StaffRide"("routeId", "yearId");

-- CreateIndex
CREATE INDEX "TransportTrip_day_status_idx" ON "TransportTrip"("day", "status");

-- CreateIndex
CREATE UNIQUE INDEX "TransportTrip_routeId_day_direction_start_key" ON "TransportTrip"("routeId", "day", "direction", "start");

-- CreateIndex
CREATE UNIQUE INDEX "TripRider_tripId_studentId_key" ON "TripRider"("tripId", "studentId");

-- CreateIndex
CREATE UNIQUE INDEX "TripRider_tripId_staffId_key" ON "TripRider"("tripId", "staffId");

-- CreateIndex
CREATE INDEX "TripFix_tripId_createdAt_idx" ON "TripFix"("tripId", "createdAt");

-- CreateIndex
CREATE INDEX "RideRequest_studentId_status_idx" ON "RideRequest"("studentId", "status");

-- CreateIndex
CREATE INDEX "FleetRecord_vehicleId_kind_day_idx" ON "FleetRecord"("vehicleId", "kind", "day");

-- CreateIndex
CREATE UNIQUE INDEX "TransportDriver_staffId_key" ON "TransportDriver"("staffId");

-- CreateIndex
CREATE UNIQUE INDEX "TransportRoute_conductorId_key" ON "TransportRoute"("conductorId");

-- AddForeignKey
ALTER TABLE "TransportDriver" ADD CONSTRAINT "TransportDriver_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportRoute" ADD CONSTRAINT "TransportRoute_conductorId_fkey" FOREIGN KEY ("conductorId") REFERENCES "StaffMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffRide" ADD CONSTRAINT "StaffRide_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffRide" ADD CONSTRAINT "StaffRide_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffRide" ADD CONSTRAINT "StaffRide_stopId_fkey" FOREIGN KEY ("stopId") REFERENCES "TransportStop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StaffRide" ADD CONSTRAINT "StaffRide_yearId_fkey" FOREIGN KEY ("yearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportTrip" ADD CONSTRAINT "TransportTrip_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportTrip" ADD CONSTRAINT "TransportTrip_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "TransportVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportTrip" ADD CONSTRAINT "TransportTrip_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "TransportDriver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportTrip" ADD CONSTRAINT "TransportTrip_conductorId_fkey" FOREIGN KEY ("conductorId") REFERENCES "StaffMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripRider" ADD CONSTRAINT "TripRider_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "TransportTrip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripRider" ADD CONSTRAINT "TripRider_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripRider" ADD CONSTRAINT "TripRider_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "StaffMember"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TripFix" ADD CONSTRAINT "TripFix_tripId_fkey" FOREIGN KEY ("tripId") REFERENCES "TransportTrip"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RideRequest" ADD CONSTRAINT "RideRequest_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FleetRecord" ADD CONSTRAINT "FleetRecord_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "TransportVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FleetRecord" ADD COLUMN attachment BYTEA, ADD COLUMN mime TEXT;
ALTER TABLE "TripRider" ADD CONSTRAINT "one_passenger" CHECK (num_nonnulls("studentId","staffId")=1);
CREATE UNIQUE INDEX "staff_active_ride" ON "StaffRide" ("staffId","yearId") WHERE "endDate" IS NULL;

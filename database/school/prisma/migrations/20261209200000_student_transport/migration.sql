-- CreateEnum
CREATE TYPE "TransportVehicleType" AS ENUM ('BUS', 'VAN', 'OTHER');

-- CreateEnum
CREATE TYPE "TransportVehicleStatus" AS ENUM ('ACTIVE', 'MAINTENANCE', 'RETIRED');

-- CreateEnum
CREATE TYPE "TransportDriverStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "TransportRouteStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "StudentTransportAllocationStatus" AS ENUM ('ACTIVE', 'ENDED');

-- CreateTable
CREATE TABLE "TransportVehicle" (
    "id" UUID NOT NULL,
    "registrationNumber" VARCHAR(24) NOT NULL,
    "vehicleType" "TransportVehicleType" NOT NULL,
    "make" VARCHAR(80),
    "model" VARCHAR(80),
    "capacity" INTEGER NOT NULL,
    "status" "TransportVehicleStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "TransportVehicle_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportDriver" (
    "id" UUID NOT NULL,
    "employeeNumber" VARCHAR(40) NOT NULL,
    "firstName" VARCHAR(80) NOT NULL,
    "lastName" VARCHAR(80) NOT NULL,
    "phone" VARCHAR(24) NOT NULL,
    "licenseNumber" VARCHAR(64) NOT NULL,
    "licenseExpiresOn" DATE NOT NULL,
    "status" "TransportDriverStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "TransportDriver_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportRoute" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(1000),
    "vehicleId" UUID NOT NULL,
    "driverId" UUID NOT NULL,
    "status" "TransportRouteStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "TransportRoute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TransportStop" (
    "id" UUID NOT NULL,
    "routeId" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "sequence" INTEGER NOT NULL,
    "scheduledTime" VARCHAR(5) NOT NULL,
    "address" VARCHAR(500),

    CONSTRAINT "TransportStop_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudentTransportAllocation" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "routeId" UUID NOT NULL,
    "pickupStopId" UUID NOT NULL,
    "dropoffStopId" UUID NOT NULL,
    "status" "StudentTransportAllocationStatus" NOT NULL DEFAULT 'ACTIVE',
    "startDate" DATE NOT NULL,
    "endDate" DATE,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "StudentTransportAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TransportVehicle_registrationNumber_key" ON "TransportVehicle"("registrationNumber");

-- CreateIndex
CREATE INDEX "TransportVehicle_status_vehicleType_idx" ON "TransportVehicle"("status", "vehicleType");

-- CreateIndex
CREATE UNIQUE INDEX "TransportDriver_employeeNumber_key" ON "TransportDriver"("employeeNumber");

-- CreateIndex
CREATE UNIQUE INDEX "TransportDriver_phone_key" ON "TransportDriver"("phone");

-- CreateIndex
CREATE UNIQUE INDEX "TransportDriver_licenseNumber_key" ON "TransportDriver"("licenseNumber");

-- CreateIndex
CREATE INDEX "TransportDriver_status_lastName_firstName_idx" ON "TransportDriver"("status", "lastName", "firstName");

-- CreateIndex
CREATE INDEX "TransportDriver_licenseExpiresOn_status_idx" ON "TransportDriver"("licenseExpiresOn", "status");

-- CreateIndex
CREATE UNIQUE INDEX "TransportRoute_code_key" ON "TransportRoute"("code");

-- CreateIndex
CREATE UNIQUE INDEX "TransportRoute_vehicleId_key" ON "TransportRoute"("vehicleId");

-- CreateIndex
CREATE UNIQUE INDEX "TransportRoute_driverId_key" ON "TransportRoute"("driverId");

-- CreateIndex
CREATE INDEX "TransportRoute_status_name_idx" ON "TransportRoute"("status", "name");

-- CreateIndex
CREATE UNIQUE INDEX "TransportStop_routeId_sequence_key" ON "TransportStop"("routeId", "sequence");

-- CreateIndex
CREATE INDEX "StudentTransportAllocation_routeId_academicYearId_status_idx" ON "StudentTransportAllocation"("routeId", "academicYearId", "status");

-- CreateIndex
CREATE INDEX "StudentTransportAllocation_studentId_status_idx" ON "StudentTransportAllocation"("studentId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "StudentTransportAllocation_studentId_academicYearId_key" ON "StudentTransportAllocation"("studentId", "academicYearId");

-- AddForeignKey
ALTER TABLE "TransportRoute" ADD CONSTRAINT "TransportRoute_vehicleId_fkey" FOREIGN KEY ("vehicleId") REFERENCES "TransportVehicle"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportRoute" ADD CONSTRAINT "TransportRoute_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "TransportDriver"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TransportStop" ADD CONSTRAINT "TransportStop_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTransportAllocation" ADD CONSTRAINT "StudentTransportAllocation_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTransportAllocation" ADD CONSTRAINT "StudentTransportAllocation_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTransportAllocation" ADD CONSTRAINT "StudentTransportAllocation_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTransportAllocation" ADD CONSTRAINT "StudentTransportAllocation_pickupStopId_fkey" FOREIGN KEY ("pickupStopId") REFERENCES "TransportStop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StudentTransportAllocation" ADD CONSTRAINT "StudentTransportAllocation_dropoffStopId_fkey" FOREIGN KEY ("dropoffStopId") REFERENCES "TransportStop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

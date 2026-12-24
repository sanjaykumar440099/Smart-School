-- AlterTable
ALTER TABLE "FeeInvoice" ADD COLUMN     "billingMonth" TEXT,
ADD COLUMN     "feeScope" TEXT,
ADD COLUMN     "journey" JSONB,
ADD COLUMN     "rideId" UUID;

-- AlterTable
ALTER TABLE "FeeInvoiceItem" ADD COLUMN     "concessionPaise" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "originalPaise" INTEGER;

-- AlterTable
ALTER TABLE "FeePayment" ADD COLUMN     "collectionId" UUID,
ADD COLUMN     "split" JSONB;

-- AlterTable
ALTER TABLE "StudentTransportAllocation" ADD COLUMN     "feePolicy" JSONB;

-- CreateTable
CREATE TABLE "FeePlan" (
    "id" UUID NOT NULL,
    "yearId" UUID NOT NULL,
    "classId" UUID NOT NULL,
    "sectionId" UUID,
    "effective" TEXT NOT NULL,
    "components" JSONB NOT NULL,
    "actor" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeConcession" (
    "id" UUID NOT NULL,
    "yearId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "months" TEXT[],
    "scope" TEXT NOT NULL,
    "components" TEXT[],
    "kind" TEXT NOT NULL,
    "value" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "actor" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeeConcession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeCollection" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "requestKey" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "studentId" UUID NOT NULL,
    "yearId" UUID NOT NULL,
    "scope" TEXT NOT NULL,
    "amount" INTEGER NOT NULL,
    "available" INTEGER NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "snapshot" JSONB NOT NULL,
    "actor" UUID NOT NULL,
    "receivedAt" TIMESTAMPTZ(6) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeeCollection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeOrder" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "actor" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "yearId" UUID NOT NULL,
    "amount" INTEGER NOT NULL,
    "scope" TEXT NOT NULL,
    "months" TEXT[],
    "providerId" TEXT,
    "url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FeeOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeeSettings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "dueDay" INTEGER NOT NULL DEFAULT 10,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "before" INTEGER NOT NULL DEFAULT 3,
    "after" INTEGER NOT NULL DEFAULT 5,

    CONSTRAINT "FeeSettings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RidePrice" (
    "id" UUID NOT NULL,
    "routeId" UUID NOT NULL,
    "effective" TEXT NOT NULL,
    "rates" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RidePrice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FeePlan_yearId_classId_effective_idx" ON "FeePlan"("yearId", "classId", "effective");

-- CreateIndex
CREATE INDEX "FeeConcession_studentId_yearId_idx" ON "FeeConcession"("studentId", "yearId");

-- CreateIndex
CREATE UNIQUE INDEX "FeeCollection_number_key" ON "FeeCollection"("number");

-- CreateIndex
CREATE UNIQUE INDEX "FeeCollection_requestKey_key" ON "FeeCollection"("requestKey");

-- CreateIndex
CREATE UNIQUE INDEX "FeeCollection_reference_key" ON "FeeCollection"("reference");

-- CreateIndex
CREATE INDEX "FeeCollection_studentId_yearId_idx" ON "FeeCollection"("studentId", "yearId");

-- CreateIndex
CREATE UNIQUE INDEX "FeeOrder_key_key" ON "FeeOrder"("key");

-- CreateIndex
CREATE UNIQUE INDEX "FeeOrder_providerId_key" ON "FeeOrder"("providerId");

-- CreateIndex
CREATE INDEX "RidePrice_routeId_effective_idx" ON "RidePrice"("routeId", "effective");

-- CreateIndex
CREATE UNIQUE INDEX "FeeInvoice_studentId_academicYearId_billingMonth_feeScope_key" ON "FeeInvoice"("studentId", "academicYearId", "billingMonth", "feeScope");

ALTER TABLE "FeePlan" ADD CONSTRAINT "FeePlan_classId_fkey" FOREIGN KEY ("classId") REFERENCES "SchoolClass"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeePlan" ADD CONSTRAINT "FeePlan_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeInvoice" ADD CONSTRAINT "FeeInvoice_rideId_fkey" FOREIGN KEY ("rideId") REFERENCES "StudentTransportAllocation"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeePayment" ADD CONSTRAINT "FeePayment_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "FeeCollection"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "RidePrice" ADD CONSTRAINT "RidePrice_routeId_fkey" FOREIGN KEY ("routeId") REFERENCES "TransportRoute"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeCollection" ADD CONSTRAINT "FeeCollection_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeConcession" ADD CONSTRAINT "FeeConcession_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeOrder" ADD CONSTRAINT "FeeOrder_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeePlan" ADD CONSTRAINT "FeePlan_yearId_fkey" FOREIGN KEY ("yearId") REFERENCES "AcademicYear"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeCollection" ADD CONSTRAINT "FeeCollection_yearId_fkey" FOREIGN KEY ("yearId") REFERENCES "AcademicYear"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeConcession" ADD CONSTRAINT "FeeConcession_yearId_fkey" FOREIGN KEY ("yearId") REFERENCES "AcademicYear"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "FeeOrder" ADD CONSTRAINT "FeeOrder_yearId_fkey" FOREIGN KEY ("yearId") REFERENCES "AcademicYear"(id) ON DELETE RESTRICT ON UPDATE CASCADE;

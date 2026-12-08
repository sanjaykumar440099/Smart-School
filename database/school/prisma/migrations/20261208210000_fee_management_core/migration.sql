CREATE TYPE "FeeInvoiceStatus" AS ENUM ('ISSUED', 'PARTIALLY_PAID', 'PAID', 'CANCELLED');
CREATE TYPE "FeePaymentMethod" AS ENUM ('CASH', 'CHEQUE', 'BANK_TRANSFER', 'UPI_MANUAL', 'OTHER');
CREATE TYPE "FeePaymentStatus" AS ENUM ('RECORDED', 'PARTIALLY_REFUNDED', 'REFUNDED');

CREATE TABLE "FeeCategory" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "description" VARCHAR(300),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "FeeCategory_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "FeeCategory_code_key" ON "FeeCategory"("code");
CREATE INDEX "FeeCategory_isActive_name_idx" ON "FeeCategory"("isActive", "name");

CREATE TABLE "FeeStructure" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "academicYearId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,
    "sectionId" UUID,
    "name" VARCHAR(120) NOT NULL,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "FeeStructure_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeeStructure_totalAmount_check" CHECK ("totalAmount" > 0),
    CONSTRAINT "FeeStructure_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FeeStructure_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "FeeCategory"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FeeStructure_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "Section"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "FeeStructure_academicYearId_isActive_idx" ON "FeeStructure"("academicYearId", "isActive");
CREATE INDEX "FeeStructure_sectionId_isActive_idx" ON "FeeStructure"("sectionId", "isActive");
CREATE INDEX "FeeStructure_categoryId_academicYearId_idx" ON "FeeStructure"("categoryId", "academicYearId");

CREATE TABLE "FeeInstallment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "feeStructureId" UUID NOT NULL,
    "installmentNumber" INTEGER NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "dueDate" DATE NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeeInstallment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeeInstallment_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "FeeInstallment_feeStructureId_fkey" FOREIGN KEY ("feeStructureId") REFERENCES "FeeStructure"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FeeInstallment_feeStructureId_installmentNumber_key" ON "FeeInstallment"("feeStructureId", "installmentNumber");
CREATE INDEX "FeeInstallment_dueDate_idx" ON "FeeInstallment"("dueDate");

CREATE TABLE "FeeInvoice" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoiceNumber" VARCHAR(64) NOT NULL,
    "studentId" UUID NOT NULL,
    "academicYearId" UUID NOT NULL,
    "installmentNumber" INTEGER NOT NULL,
    "installmentLabel" VARCHAR(80) NOT NULL,
    "issuedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" DATE NOT NULL,
    "totalAmount" DECIMAL(12,2) NOT NULL,
    "paidAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "FeeInvoiceStatus" NOT NULL DEFAULT 'ISSUED',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "FeeInvoice_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeeInvoice_totalAmount_check" CHECK ("totalAmount" > 0),
    CONSTRAINT "FeeInvoice_paidAmount_check" CHECK ("paidAmount" >= 0 AND "paidAmount" <= "totalAmount"),
    CONSTRAINT "FeeInvoice_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "Student"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FeeInvoice_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "AcademicYear"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FeeInvoice_invoiceNumber_key" ON "FeeInvoice"("invoiceNumber");
CREATE UNIQUE INDEX "FeeInvoice_studentId_academicYearId_installmentNumber_key" ON "FeeInvoice"("studentId", "academicYearId", "installmentNumber");
CREATE INDEX "FeeInvoice_academicYearId_dueDate_status_idx" ON "FeeInvoice"("academicYearId", "dueDate", "status");
CREATE INDEX "FeeInvoice_studentId_status_idx" ON "FeeInvoice"("studentId", "status");

CREATE TABLE "FeeInvoiceItem" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoiceId" UUID NOT NULL,
    "feeStructureId" UUID NOT NULL,
    "categoryName" VARCHAR(100) NOT NULL,
    "feeName" VARCHAR(120) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeeInvoiceItem_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeeInvoiceItem_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "FeeInvoiceItem_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "FeeInvoice"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "FeeInvoiceItem_feeStructureId_fkey" FOREIGN KEY ("feeStructureId") REFERENCES "FeeStructure"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FeeInvoiceItem_invoiceId_feeStructureId_key" ON "FeeInvoiceItem"("invoiceId", "feeStructureId");
CREATE INDEX "FeeInvoiceItem_feeStructureId_idx" ON "FeeInvoiceItem"("feeStructureId");

CREATE TABLE "FeePayment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoiceId" UUID NOT NULL,
    "receiptNumber" VARCHAR(64) NOT NULL,
    "idempotencyKey" VARCHAR(100) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "refundedAmount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "method" "FeePaymentMethod" NOT NULL,
    "status" "FeePaymentStatus" NOT NULL DEFAULT 'RECORDED',
    "referenceNumber" VARCHAR(120),
    "note" VARCHAR(300),
    "receivedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeePayment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeePayment_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "FeePayment_refundedAmount_check" CHECK ("refundedAmount" >= 0 AND "refundedAmount" <= "amount"),
    CONSTRAINT "FeePayment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "FeeInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FeePayment_receiptNumber_key" ON "FeePayment"("receiptNumber");
CREATE UNIQUE INDEX "FeePayment_idempotencyKey_key" ON "FeePayment"("idempotencyKey");
CREATE INDEX "FeePayment_invoiceId_receivedAt_idx" ON "FeePayment"("invoiceId", "receivedAt");
CREATE INDEX "FeePayment_receivedBy_receivedAt_idx" ON "FeePayment"("receivedBy", "receivedAt");

CREATE TABLE "FeeRefund" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "paymentId" UUID NOT NULL,
    "refundNumber" VARCHAR(64) NOT NULL,
    "idempotencyKey" VARCHAR(100) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "referenceNumber" VARCHAR(120),
    "refundedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "recordedBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeeRefund_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeeRefund_amount_check" CHECK ("amount" > 0),
    CONSTRAINT "FeeRefund_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "FeePayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "FeeRefund_refundNumber_key" ON "FeeRefund"("refundNumber");
CREATE UNIQUE INDEX "FeeRefund_idempotencyKey_key" ON "FeeRefund"("idempotencyKey");
CREATE INDEX "FeeRefund_paymentId_refundedAt_idx" ON "FeeRefund"("paymentId", "refundedAt");
CREATE INDEX "FeeRefund_recordedBy_refundedAt_idx" ON "FeeRefund"("recordedBy", "refundedAt");

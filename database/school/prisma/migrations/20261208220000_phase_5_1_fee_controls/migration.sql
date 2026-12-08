CREATE TABLE "FeeInvoiceAdjustment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "invoiceId" UUID NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "idempotencyKey" VARCHAR(100) NOT NULL,
    "recordedBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeeInvoiceAdjustment_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeeInvoiceAdjustment_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "FeeInvoice"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

ALTER TABLE "FeeRefund" ADD COLUMN "requestId" UUID;

CREATE TABLE "FeeRefundRequest" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "paymentId" UUID NOT NULL,
    "idempotencyKey" VARCHAR(100) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "reason" VARCHAR(300) NOT NULL,
    "referenceNumber" VARCHAR(120),
    "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    "requestedBy" UUID NOT NULL,
    "reviewedBy" UUID,
    "reviewedAt" TIMESTAMPTZ(6),
    "reviewNote" VARCHAR(300),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "FeeRefundRequest_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "FeeRefundRequest_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "FeePayment"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "FeeRefundRequest_status_check" CHECK ("status" IN ('PENDING', 'APPROVED', 'REJECTED'))
);

ALTER TABLE "FeeRefund" ADD CONSTRAINT "FeeRefund_requestId_fkey"
FOREIGN KEY ("requestId") REFERENCES "FeeRefundRequest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE UNIQUE INDEX "FeeInvoiceAdjustment_idempotencyKey_key" ON "FeeInvoiceAdjustment"("idempotencyKey");
CREATE INDEX "FeeInvoiceAdjustment_invoiceId_createdAt_idx" ON "FeeInvoiceAdjustment"("invoiceId", "createdAt");
CREATE INDEX "FeeInvoiceAdjustment_recordedBy_createdAt_idx" ON "FeeInvoiceAdjustment"("recordedBy", "createdAt");
CREATE UNIQUE INDEX "FeeRefundRequest_idempotencyKey_key" ON "FeeRefundRequest"("idempotencyKey");
CREATE INDEX "FeeRefundRequest_status_createdAt_idx" ON "FeeRefundRequest"("status", "createdAt");
CREATE INDEX "FeeRefundRequest_paymentId_createdAt_idx" ON "FeeRefundRequest"("paymentId", "createdAt");
CREATE INDEX "FeeRefundRequest_requestedBy_createdAt_idx" ON "FeeRefundRequest"("requestedBy", "createdAt");
CREATE INDEX "FeeRefundRequest_reviewedBy_reviewedAt_idx" ON "FeeRefundRequest"("reviewedBy", "reviewedAt");
CREATE UNIQUE INDEX "FeeRefund_requestId_key" ON "FeeRefund"("requestId");

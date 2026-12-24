BEGIN;
ALTER TABLE "FeeInvoiceItem" DROP CONSTRAINT "FeeInvoiceItem_amount_check",
ADD CONSTRAINT "FeeInvoiceItem_amount_check" CHECK (
("originalPaise" IS NULL AND amount>0 AND "concessionPaise"=0) OR
("originalPaise" IS NOT NULL AND "originalPaise">=0 AND "concessionPaise" BETWEEN 0 AND "originalPaise" AND amount*100="originalPaise"-"concessionPaise"));
ALTER TABLE "FeeInvoice" DROP CONSTRAINT "FeeInvoice_totalAmount_check",
ADD CONSTRAINT "FeeInvoice_totalAmount_check" CHECK ("totalAmount">0 OR ("billingMonth" IS NOT NULL AND "totalAmount"=0 AND status='PAID'));
ALTER TABLE "FeeStructure" DROP CONSTRAINT "FeeStructure_totalAmount_check",
ADD CONSTRAINT "FeeStructure_totalAmount_check" CHECK ("totalAmount">0 OR ("totalAmount"=0 AND NOT "isActive"));
COMMIT;
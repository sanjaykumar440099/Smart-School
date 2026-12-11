BEGIN;
CREATE TABLE "SubscriptionReceipt" (
  id uuid PRIMARY KEY,
  "invoiceId" uuid NOT NULL REFERENCES "SubscriptionInvoice"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  reference varchar(100) UNIQUE,
  "receivedAt" timestamptz(6) NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "SubscriptionReceipt_invoiceId_receivedAt_idx" ON "SubscriptionReceipt"("invoiceId","receivedAt");
CREATE INDEX "SubscriptionReceipt_receivedAt_idx" ON "SubscriptionReceipt"("receivedAt");
-- Preserve dated INR receipts already recognized by the original revenue reports.
INSERT INTO "SubscriptionReceipt" (id,"invoiceId",amount,"receivedAt")
SELECT gen_random_uuid(),id,amount,"paidAt" FROM "SubscriptionInvoice"
WHERE status='PAID' AND currency='INR' AND amount>0 AND "paidAt" IS NOT NULL;
COMMIT;

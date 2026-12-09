-- CreateEnum
CREATE TYPE "InventoryPurchaseOrderStatus" AS ENUM ('ORDERED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED');

-- CreateTable
CREATE TABLE "InventorySupplier" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "contactName" VARCHAR(120),
    "email" VARCHAR(254),
    "phone" VARCHAR(40),
    "address" VARCHAR(500),
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdBy" UUID NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "InventorySupplier_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryPurchaseOrder" (
    "id" UUID NOT NULL,
    "orderNumber" VARCHAR(40) NOT NULL,
    "supplierId" UUID NOT NULL,
    "locationId" UUID NOT NULL,
    "status" "InventoryPurchaseOrderStatus" NOT NULL DEFAULT 'ORDERED',
    "expectedAt" DATE,
    "notes" VARCHAR(500),
    "createdBy" UUID NOT NULL,
    "orderedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedAt" TIMESTAMPTZ(6),
    "cancelledAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "InventoryPurchaseOrder_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "InventoryPurchaseOrderLine" (
    "id" UUID NOT NULL,
    "purchaseOrderId" UUID NOT NULL,
    "itemId" UUID NOT NULL,
    "orderedQuantity" INTEGER NOT NULL,
    "receivedQuantity" INTEGER NOT NULL DEFAULT 0,
    "unitCost" DECIMAL(12,2),

    CONSTRAINT "InventoryPurchaseOrderLine_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "InventorySupplier_code_key" ON "InventorySupplier"("code");
CREATE INDEX "InventorySupplier_isActive_name_idx" ON "InventorySupplier"("isActive", "name");
CREATE UNIQUE INDEX "InventoryPurchaseOrder_orderNumber_key" ON "InventoryPurchaseOrder"("orderNumber");
CREATE INDEX "InventoryPurchaseOrder_status_orderedAt_idx" ON "InventoryPurchaseOrder"("status", "orderedAt");
CREATE INDEX "InventoryPurchaseOrder_supplierId_orderedAt_idx" ON "InventoryPurchaseOrder"("supplierId", "orderedAt");
CREATE INDEX "InventoryPurchaseOrder_locationId_status_idx" ON "InventoryPurchaseOrder"("locationId", "status");
CREATE UNIQUE INDEX "InventoryPurchaseOrderLine_purchaseOrderId_itemId_key" ON "InventoryPurchaseOrderLine"("purchaseOrderId", "itemId");
CREATE INDEX "InventoryPurchaseOrderLine_itemId_purchaseOrderId_idx" ON "InventoryPurchaseOrderLine"("itemId", "purchaseOrderId");

-- AddForeignKey
ALTER TABLE "InventoryPurchaseOrder" ADD CONSTRAINT "InventoryPurchaseOrder_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "InventorySupplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryPurchaseOrder" ADD CONSTRAINT "InventoryPurchaseOrder_locationId_fkey" FOREIGN KEY ("locationId") REFERENCES "InventoryLocation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryPurchaseOrderLine" ADD CONSTRAINT "InventoryPurchaseOrderLine_purchaseOrderId_fkey" FOREIGN KEY ("purchaseOrderId") REFERENCES "InventoryPurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "InventoryPurchaseOrderLine" ADD CONSTRAINT "InventoryPurchaseOrderLine_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "InventoryItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

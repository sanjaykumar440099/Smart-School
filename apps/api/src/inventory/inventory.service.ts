import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateInventoryItemDto } from './dto/create-inventory-item.dto.js';
import type { CreateInventoryLocationDto } from './dto/create-inventory-location.dto.js';
import type { CreateInventoryMovementDto } from './dto/create-inventory-movement.dto.js';
import type { CreateInventoryPurchaseOrderDto } from './dto/create-inventory-purchase-order.dto.js';
import type { CreateInventorySupplierDto } from './dto/create-inventory-supplier.dto.js';
import type { CreateInventoryTransferDto } from './dto/create-inventory-transfer.dto.js';
import type { ReceiveInventoryPurchaseOrderDto } from './dto/receive-inventory-purchase-order.dto.js';

@Injectable()
export class InventoryService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async adminOverview(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [items, locations, movements, suppliers, purchaseOrders, transfers] = await Promise.all([
        client.inventoryItem.findMany({ where: { isActive: true }, include: { stocks: { include: { location: { select: { id: true, code: true, name: true } } }, orderBy: { location: { name: 'asc' } } } }, orderBy: [{ category: 'asc' }, { name: 'asc' }], take: 1000 }),
        client.inventoryLocation.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
        client.inventoryMovement.findMany({ include: { item: { select: { id: true, sku: true, name: true, unit: true } }, location: { select: { id: true, code: true, name: true } } }, orderBy: { createdAt: 'desc' }, take: 500 }),
        client.inventorySupplier.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
        client.inventoryPurchaseOrder.findMany({
          include: {
            supplier: { select: { id: true, code: true, name: true } },
            location: { select: { id: true, code: true, name: true } },
            lines: { include: { item: { select: { id: true, sku: true, name: true, unit: true } } }, orderBy: { item: { name: 'asc' } } },
          },
          orderBy: { orderedAt: 'desc' },
          take: 200,
        }),
        client.inventoryTransfer.findMany({
          include: {
            item: { select: { id: true, sku: true, name: true, unit: true } },
            fromLocation: { select: { id: true, code: true, name: true } },
            toLocation: { select: { id: true, code: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 200,
        }),
      ]);
      return { items, locations, movements, suppliers, purchaseOrders, transfers };
    });
  }

  async createItem(schoolId: string, actorId: string, input: CreateInventoryItemDto) {
    const name = input.name.trim();
    const unit = input.unit.trim();
    const sku = input.sku?.trim().toUpperCase() || null;
    if (name.length < 2 || !unit) throw new BadRequestException({ code: 'INVALID_INVENTORY_ITEM', message: 'Enter an item name and unit.' });
    try {
      return await this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
        const item = await tx.inventoryItem.create({ data: { sku, name, category: input.category?.trim() || null, unit, reorderLevel: input.reorderLevel, createdBy: actorId } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'inventory.item.create', entityType: 'InventoryItem', entityId: item.id, metadata: { sku, name, category: item.category, unit, reorderLevel: item.reorderLevel } } });
        return item;
      }));
    } catch (error) {
      if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'INVENTORY_SKU_ALREADY_EXISTS', message: 'An inventory item with this SKU already exists.' });
      throw error;
    }
  }

  async createLocation(schoolId: string, actorId: string, input: CreateInventoryLocationDto) {
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    if (code.length < 2 || name.length < 2) throw new BadRequestException({ code: 'INVALID_INVENTORY_LOCATION', message: 'Enter a location code and name.' });
    try {
      return await this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
        const location = await tx.inventoryLocation.create({ data: { code, name, createdBy: actorId } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'inventory.location.create', entityType: 'InventoryLocation', entityId: location.id, metadata: { code, name } } });
        return location;
      }));
    } catch (error) {
      if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'INVENTORY_LOCATION_ALREADY_EXISTS', message: 'A location with this code or name already exists.' });
      throw error;
    }
  }

  async createSupplier(schoolId: string, actorId: string, input: CreateInventorySupplierDto) {
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    if (code.length < 2 || name.length < 2) throw new BadRequestException({ code: 'INVALID_INVENTORY_SUPPLIER', message: 'Enter a supplier code and name.' });
    try {
      return await this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
        const supplier = await tx.inventorySupplier.create({
          data: {
            code,
            name,
            contactName: input.contactName?.trim() || null,
            email: input.email?.trim().toLowerCase() || null,
            phone: input.phone?.trim() || null,
            address: input.address?.trim() || null,
            createdBy: actorId,
          },
        });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'inventory.supplier.create', entityType: 'InventorySupplier', entityId: supplier.id, metadata: { code, name } } });
        return supplier;
      }));
    } catch (error) {
      if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'INVENTORY_SUPPLIER_CODE_ALREADY_EXISTS', message: 'A supplier with this code already exists.' });
      throw error;
    }
  }

  async createPurchaseOrder(schoolId: string, actorId: string, input: CreateInventoryPurchaseOrderDto) {
    const itemIds = input.lines.map(({ itemId }) => itemId);
    if (new Set(itemIds).size !== itemIds.length) throw new BadRequestException({ code: 'DUPLICATE_PURCHASE_ORDER_ITEM', message: 'Each inventory item can appear only once on a purchase order.' });
    const today = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const orderNumber = `PO-${today}-${randomUUID().slice(0, 8).toUpperCase()}`;
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      const [supplier, location, items] = await Promise.all([
        tx.inventorySupplier.findUnique({ where: { id: input.supplierId }, select: { id: true, code: true, name: true, isActive: true } }),
        tx.inventoryLocation.findUnique({ where: { id: input.locationId }, select: { id: true, code: true, name: true, isActive: true } }),
        tx.inventoryItem.findMany({ where: { id: { in: itemIds }, isActive: true }, select: { id: true, name: true, unit: true } }),
      ]);
      if (!supplier?.isActive) throw new NotFoundException({ code: 'INVENTORY_SUPPLIER_NOT_FOUND', message: 'The active supplier was not found.' });
      if (!location?.isActive) throw new NotFoundException({ code: 'INVENTORY_LOCATION_NOT_FOUND', message: 'The active receiving location was not found.' });
      if (items.length !== itemIds.length) throw new NotFoundException({ code: 'INVENTORY_ITEM_NOT_FOUND', message: 'One or more active inventory items were not found.' });

      const order = await tx.inventoryPurchaseOrder.create({
        data: {
          orderNumber,
          supplierId: supplier.id,
          locationId: location.id,
          expectedAt: input.expectedAt ? new Date(input.expectedAt) : null,
          notes: input.notes?.trim() || null,
          createdBy: actorId,
          lines: { create: input.lines.map(({ itemId, orderedQuantity, unitCost }) => ({ itemId, orderedQuantity, unitCost })) },
        },
        include: { lines: true },
      });
      await tx.schoolAuditLog.create({
        data: {
          actorUserId: actorId,
          action: 'inventory.purchase-order.create',
          entityType: 'InventoryPurchaseOrder',
          entityId: order.id,
          metadata: { orderNumber, supplierId: supplier.id, supplierCode: supplier.code, locationId: location.id, lines: order.lines.map(({ itemId, orderedQuantity }) => ({ itemId, orderedQuantity })) },
        },
      });
      return order;
    }));
  }

  async receivePurchaseOrder(schoolId: string, actorId: string, orderId: string, input: ReceiveInventoryPurchaseOrderDto) {
    const itemIds = input.lines.map(({ itemId }) => itemId);
    if (new Set(itemIds).size !== itemIds.length) throw new BadRequestException({ code: 'DUPLICATE_RECEIPT_ITEM', message: 'Each item can appear only once in a receipt.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "InventoryPurchaseOrder" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
      const order = await tx.inventoryPurchaseOrder.findUnique({ where: { id: orderId }, include: { lines: { include: { item: { select: { id: true, name: true, unit: true } } } } } });
      if (!order) throw new NotFoundException({ code: 'PURCHASE_ORDER_NOT_FOUND', message: 'The purchase order was not found.' });
      if (order.status === 'CANCELLED' || order.status === 'RECEIVED') throw new ConflictException({ code: 'PURCHASE_ORDER_NOT_RECEIVABLE', message: 'This purchase order cannot receive more stock.' });

      const receiptLines = input.lines.map((receipt) => {
        const orderLine = order.lines.find(({ itemId }) => itemId === receipt.itemId);
        if (!orderLine) throw new BadRequestException({ code: 'PURCHASE_ORDER_ITEM_NOT_FOUND', message: 'A received item is not on this purchase order.' });
        const remaining = orderLine.orderedQuantity - orderLine.receivedQuantity;
        if (receipt.quantity > remaining) throw new ConflictException({ code: 'PURCHASE_ORDER_RECEIPT_EXCEEDS_REMAINING', message: `Only ${remaining} ${orderLine.item.unit} remain to be received for ${orderLine.item.name}.` });
        return { orderLine, quantity: receipt.quantity };
      }).sort((left, right) => left.orderLine.itemId.localeCompare(right.orderLine.itemId));

      const received: Array<{ itemId: string; itemName: string; quantity: number; stock: number }> = [];
      for (const { orderLine, quantity } of receiptLines) {
        const stockKey = { itemId_locationId: { itemId: orderLine.itemId, locationId: order.locationId } };
        await tx.inventoryStock.upsert({ where: stockKey, create: { itemId: orderLine.itemId, locationId: order.locationId, quantity: 0 }, update: {} });
        const stock = await tx.inventoryStock.update({ where: stockKey, data: { quantity: { increment: quantity } } });
        await tx.inventoryPurchaseOrderLine.update({ where: { id: orderLine.id }, data: { receivedQuantity: { increment: quantity } } });
        await tx.inventoryMovement.create({
          data: {
            itemId: orderLine.itemId,
            locationId: order.locationId,
            movementType: 'RECEIPT',
            quantityChange: quantity,
            note: `${order.orderNumber} receipt`,
            actorUserId: actorId,
          },
        });
        received.push({ itemId: orderLine.itemId, itemName: orderLine.item.name, quantity, stock: stock.quantity });
      }

      const allLines = await tx.inventoryPurchaseOrderLine.findMany({ where: { purchaseOrderId: order.id }, select: { orderedQuantity: true, receivedQuantity: true } });
      const status = allLines.every(({ orderedQuantity, receivedQuantity }) => receivedQuantity >= orderedQuantity) ? 'RECEIVED' : 'PARTIALLY_RECEIVED';
      const updatedOrder = await tx.inventoryPurchaseOrder.update({
        where: { id: order.id },
        data: { status, receivedAt: status === 'RECEIVED' ? new Date() : null },
      });
      await tx.schoolAuditLog.create({
        data: {
          actorUserId: actorId,
          action: 'inventory.purchase-order.receive',
          entityType: 'InventoryPurchaseOrder',
          entityId: order.id,
          metadata: { orderNumber: order.orderNumber, status, lines: received },
        },
      });
      return { order: updatedOrder, received };
    }));
  }

  async cancelPurchaseOrder(schoolId: string, actorId: string, orderId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "InventoryPurchaseOrder" WHERE "id" = ${orderId}::uuid FOR UPDATE`;
      const order = await tx.inventoryPurchaseOrder.findUnique({ where: { id: orderId }, include: { lines: { select: { receivedQuantity: true } } } });
      if (!order) throw new NotFoundException({ code: 'PURCHASE_ORDER_NOT_FOUND', message: 'The purchase order was not found.' });
      if (order.status !== 'ORDERED' || order.lines.some(({ receivedQuantity }) => receivedQuantity > 0)) throw new ConflictException({ code: 'PURCHASE_ORDER_NOT_CANCELLABLE', message: 'Only an order with no stock receipts can be cancelled.' });
      const cancelled = await tx.inventoryPurchaseOrder.update({ where: { id: order.id }, data: { status: 'CANCELLED', cancelledAt: new Date() } });
      await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'inventory.purchase-order.cancel', entityType: 'InventoryPurchaseOrder', entityId: order.id, metadata: { orderNumber: order.orderNumber } } });
      return cancelled;
    }));
  }

  async createTransfer(schoolId: string, actorId: string, input: CreateInventoryTransferDto) {
    if (input.fromLocationId === input.toLocationId) throw new BadRequestException({ code: 'INVENTORY_TRANSFER_SAME_LOCATION', message: 'Choose two different inventory locations.' });
    const today = new Date().toISOString().slice(0, 10).replaceAll('-', '');
    const transferNumber = `TR-${today}-${randomUUID().slice(0, 8).toUpperCase()}`;
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      const [item, source, destination] = await Promise.all([
        tx.inventoryItem.findUnique({ where: { id: input.itemId }, select: { id: true, name: true, unit: true, isActive: true } }),
        tx.inventoryLocation.findUnique({ where: { id: input.fromLocationId }, select: { id: true, code: true, name: true, isActive: true } }),
        tx.inventoryLocation.findUnique({ where: { id: input.toLocationId }, select: { id: true, code: true, name: true, isActive: true } }),
      ]);
      if (!item?.isActive) throw new NotFoundException({ code: 'INVENTORY_ITEM_NOT_FOUND', message: 'The active inventory item was not found.' });
      if (!source?.isActive) throw new NotFoundException({ code: 'INVENTORY_SOURCE_LOCATION_NOT_FOUND', message: 'The active source location was not found.' });
      if (!destination?.isActive) throw new NotFoundException({ code: 'INVENTORY_DESTINATION_LOCATION_NOT_FOUND', message: 'The active destination location was not found.' });

      await tx.inventoryStock.createMany({
        data: [source.id, destination.id].map((locationId) => ({ itemId: item.id, locationId, quantity: 0, updatedAt: new Date() })),
        skipDuplicates: true,
      });
      for (const locationId of [source.id, destination.id].sort()) {
        await tx.$queryRaw`SELECT "itemId" FROM "InventoryStock" WHERE "itemId" = ${item.id}::uuid AND "locationId" = ${locationId}::uuid FOR UPDATE`;
      }

      const sourceKey = { itemId_locationId: { itemId: item.id, locationId: source.id } };
      const destinationKey = { itemId_locationId: { itemId: item.id, locationId: destination.id } };
      const sourceStock = await tx.inventoryStock.findUniqueOrThrow({ where: sourceKey, select: { quantity: true } });
      if (input.quantity > sourceStock.quantity) throw new ConflictException({ code: 'INSUFFICIENT_INVENTORY_STOCK', message: `Only ${sourceStock.quantity} ${item.unit} are available at ${source.name}.` });

      const sourceUpdated = await tx.inventoryStock.update({ where: sourceKey, data: { quantity: { decrement: input.quantity } } });
      const destinationUpdated = await tx.inventoryStock.update({ where: destinationKey, data: { quantity: { increment: input.quantity } } });
      const transfer = await tx.inventoryTransfer.create({
        data: {
          transferNumber,
          itemId: item.id,
          fromLocationId: source.id,
          toLocationId: destination.id,
          quantity: input.quantity,
          note: input.note?.trim() || null,
          actorUserId: actorId,
        },
      });
      await tx.inventoryMovement.createMany({
        data: [
          { itemId: item.id, locationId: source.id, movementType: 'TRANSFER_OUT', quantityChange: -input.quantity, note: `${transferNumber} to ${destination.code}`, actorUserId: actorId, transferId: transfer.id },
          { itemId: item.id, locationId: destination.id, movementType: 'TRANSFER_IN', quantityChange: input.quantity, note: `${transferNumber} from ${source.code}`, actorUserId: actorId, transferId: transfer.id },
        ],
      });
      await tx.schoolAuditLog.create({
        data: {
          actorUserId: actorId,
          action: 'inventory.transfer.create',
          entityType: 'InventoryTransfer',
          entityId: transfer.id,
          metadata: {
            transferNumber,
            itemId: item.id,
            itemName: item.name,
            quantity: input.quantity,
            fromLocationId: source.id,
            fromLocationCode: source.code,
            fromQuantity: sourceUpdated.quantity,
            toLocationId: destination.id,
            toLocationCode: destination.code,
            toQuantity: destinationUpdated.quantity,
            note: transfer.note,
          },
        },
      });
      return { transfer, fromQuantity: sourceUpdated.quantity, toQuantity: destinationUpdated.quantity };
    }));
  }

  async createMovement(schoolId: string, actorId: string, input: CreateInventoryMovementDto) {
    if (input.movementType === 'RECEIPT' && input.quantity <= 0) throw new BadRequestException({ code: 'INVALID_RECEIPT_QUANTITY', message: 'A receipt quantity must be greater than zero.' });
    if (input.movementType === 'ISSUE' && input.quantity <= 0) throw new BadRequestException({ code: 'INVALID_ISSUE_QUANTITY', message: 'An issue quantity must be greater than zero.' });
    if (input.movementType === 'ADJUSTMENT' && input.quantity === 0) throw new BadRequestException({ code: 'INVALID_ADJUSTMENT', message: 'A stock adjustment must change the quantity.' });
    const quantityChange = input.movementType === 'ISSUE' ? -input.quantity : input.quantity;
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      const [item, location] = await Promise.all([
        tx.inventoryItem.findUnique({ where: { id: input.itemId }, select: { id: true, name: true, unit: true, isActive: true } }),
        tx.inventoryLocation.findUnique({ where: { id: input.locationId }, select: { id: true, code: true, name: true, isActive: true } }),
      ]);
      if (!item?.isActive) throw new NotFoundException({ code: 'INVENTORY_ITEM_NOT_FOUND', message: 'The active inventory item was not found.' });
      if (!location?.isActive) throw new NotFoundException({ code: 'INVENTORY_LOCATION_NOT_FOUND', message: 'The active inventory location was not found.' });

      await tx.inventoryStock.createMany({ data: [{ itemId: item.id, locationId: location.id, quantity: 0, updatedAt: new Date() }], skipDuplicates: true });
      await tx.$queryRaw`SELECT "itemId" FROM "InventoryStock" WHERE "itemId" = ${item.id}::uuid AND "locationId" = ${location.id}::uuid FOR UPDATE`;
      const stock = await tx.inventoryStock.findUniqueOrThrow({ where: { itemId_locationId: { itemId: item.id, locationId: location.id } }, select: { quantity: true } });
      const updatedQuantity = stock.quantity + quantityChange;
      if (updatedQuantity < 0) throw new ConflictException({ code: 'INSUFFICIENT_INVENTORY_STOCK', message: `Only ${stock.quantity} ${item.unit} are available at ${location.name}.` });
      const updatedStock = await tx.inventoryStock.update({ where: { itemId_locationId: { itemId: item.id, locationId: location.id } }, data: { quantity: updatedQuantity } });
      const movement = await tx.inventoryMovement.create({ data: { itemId: item.id, locationId: location.id, movementType: input.movementType, quantityChange, note: input.note?.trim() || null, actorUserId: actorId } });
      await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: `inventory.${input.movementType.toLowerCase()}`, entityType: 'InventoryMovement', entityId: movement.id, metadata: { itemId: item.id, itemName: item.name, locationId: location.id, locationCode: location.code, quantityChange, resultingQuantity: updatedStock.quantity, note: movement.note } } });
      return { movement, quantity: updatedStock.quantity };
    }));
  }

  private isUniqueConstraint(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}

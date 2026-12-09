import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateInventoryItemDto } from './dto/create-inventory-item.dto.js';
import type { CreateInventoryLocationDto } from './dto/create-inventory-location.dto.js';
import type { CreateInventoryMovementDto } from './dto/create-inventory-movement.dto.js';

@Injectable()
export class InventoryService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async adminOverview(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [items, locations, movements] = await Promise.all([
        client.inventoryItem.findMany({ where: { isActive: true }, include: { stocks: { include: { location: { select: { id: true, code: true, name: true } } }, orderBy: { location: { name: 'asc' } } } }, orderBy: [{ category: 'asc' }, { name: 'asc' }], take: 1000 }),
        client.inventoryLocation.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
        client.inventoryMovement.findMany({ include: { item: { select: { id: true, sku: true, name: true, unit: true } }, location: { select: { id: true, code: true, name: true } } }, orderBy: { createdAt: 'desc' }, take: 500 }),
      ]);
      return { items, locations, movements };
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

import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { CreateInventoryItemDto } from './dto/create-inventory-item.dto.js';
import { CreateInventoryLocationDto } from './dto/create-inventory-location.dto.js';
import { CreateInventoryMovementDto } from './dto/create-inventory-movement.dto.js';
import { CreateInventoryPurchaseOrderDto } from './dto/create-inventory-purchase-order.dto.js';
import { CreateInventorySupplierDto } from './dto/create-inventory-supplier.dto.js';
import { ReceiveInventoryPurchaseOrderDto } from './dto/receive-inventory-purchase-order.dto.js';
import { CreateInventoryTransferDto } from './dto/create-inventory-transfer.dto.js';
import { InventoryService } from './inventory.service.js';

@ApiTags('School inventory')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('inventory')
@Controller('school/inventory')
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get('admin')
  @RequirePermissions('school:inventory:read')
  @ApiOperation({ summary: 'Get active inventory items, locations, stock levels, and movements' })
  adminOverview(@Req() request: AuthenticatedSchoolRequest) {
    return this.inventory.adminOverview(request.schoolUser.schoolId);
  }

  @Post('admin/items')
  @RequirePermissions('school:inventory:manage')
  createItem(@Body() input: CreateInventoryItemDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.inventory.createItem(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('admin/locations')
  @RequirePermissions('school:inventory:manage')
  createLocation(@Body() input: CreateInventoryLocationDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.inventory.createLocation(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('admin/movements')
  @RequirePermissions('school:inventory:manage')
  createMovement(@Body() input: CreateInventoryMovementDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.inventory.createMovement(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('admin/suppliers')
  @RequirePermissions('school:inventory:manage')
  createSupplier(@Body() input: CreateInventorySupplierDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.inventory.createSupplier(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('admin/purchase-orders')
  @RequirePermissions('school:inventory:manage')
  createPurchaseOrder(@Body() input: CreateInventoryPurchaseOrderDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.inventory.createPurchaseOrder(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('admin/purchase-orders/:id/receipts')
  @RequirePermissions('school:inventory:manage')
  receivePurchaseOrder(
    @Param('id', new ParseUUIDPipe()) orderId: string,
    @Body() input: ReceiveInventoryPurchaseOrderDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.inventory.receivePurchaseOrder(request.schoolUser.schoolId, request.schoolUser.id, orderId, input);
  }

  @Post('admin/purchase-orders/:id/cancel')
  @RequirePermissions('school:inventory:manage')
  cancelPurchaseOrder(@Param('id', new ParseUUIDPipe()) orderId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.inventory.cancelPurchaseOrder(request.schoolUser.schoolId, request.schoolUser.id, orderId);
  }

  @Post('admin/transfers')
  @RequirePermissions('school:inventory:manage')
  createTransfer(@Body() input: CreateInventoryTransferDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.inventory.createTransfer(request.schoolUser.schoolId, request.schoolUser.id, input);
  }
}

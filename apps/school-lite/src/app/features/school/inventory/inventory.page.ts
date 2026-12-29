import { canPerform } from '../../../core/navigation/sidebar.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { InventoryService } from '../services/inventory.service';
import { DatePickerComponent } from '../students/date-picker/date-picker.component';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

interface InventoryLocation { id: string; code: string; name: string; isActive: boolean; }
interface InventoryStock { locationId: string; quantity: number; location: Pick<InventoryLocation, 'id' | 'code' | 'name'>; }
interface InventoryItem { id: string; sku: string | null; name: string; category: string | null; unit: string; reorderLevel: number; stocks: InventoryStock[]; }
interface InventoryMovement { id: string; movementType: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'TRANSFER_OUT' | 'TRANSFER_IN'; quantityChange: number; note: string | null; createdAt: string; item: Pick<InventoryItem, 'id' | 'sku' | 'name' | 'unit'>; location: Pick<InventoryLocation, 'id' | 'code' | 'name'>; }
interface InventorySupplier { id: string; code: string; name: string; contactName: string | null; email: string | null; phone: string | null; }
interface InventoryPurchaseOrderLine { id: string; itemId: string; orderedQuantity: number; receivedQuantity: number; unitCost: string | null; item: Pick<InventoryItem, 'id' | 'sku' | 'name' | 'unit'>; }
interface InventoryPurchaseOrder { id: string; orderNumber: string; status: 'ORDERED' | 'PARTIALLY_RECEIVED' | 'RECEIVED' | 'CANCELLED'; expectedAt: string | null; orderedAt: string; receivedAt: string | null; notes: string | null; supplier: Pick<InventorySupplier, 'id' | 'code' | 'name'>; location: Pick<InventoryLocation, 'id' | 'code' | 'name'>; lines: InventoryPurchaseOrderLine[]; }
interface InventoryTransfer { id: string; transferNumber: string; quantity: number; note: string | null; createdAt: string; item: Pick<InventoryItem, 'id' | 'sku' | 'name' | 'unit'>; fromLocation: Pick<InventoryLocation, 'id' | 'code' | 'name'>; toLocation: Pick<InventoryLocation, 'id' | 'code' | 'name'>; }
interface InventoryOverview { items: InventoryItem[]; locations: InventoryLocation[]; movements: InventoryMovement[]; suppliers: InventorySupplier[]; purchaseOrders: InventoryPurchaseOrder[]; transfers: InventoryTransfer[]; }

@Component({
  selector: 'app-school-inventory-page',
  imports: [TranslatePipe, DatePipe, FormsModule, RouterLink, DatePickerComponent],
  templateUrl: './inventory.page.html',

  styleUrl: './inventory.page.scss',
})
export class SchoolInventoryPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  readonly canWrite = canPerform('school:inventory:manage');

  readonly language = inject(LanguageService);
  private readonly api = inject(InventoryService);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  overview: InventoryOverview | null = null;
  itemForm = { sku: '', name: '', category: '', unit: 'each', reorderLevel: 0 };
  locationForm = { code: '', name: '' };
  supplierForm = { code: '', name: '', contactName: '', email: '', phone: '', address: '' };
  transferForm = { itemId: '', fromLocationId: '', toLocationId: '', quantity: 1, note: '' };
  purchaseForm: { supplierId: string; locationId: string; expectedAt: string; notes: string; lines: Array<{ itemId: string; orderedQuantity: number; unitCost: number | null }> } = {
    supplierId: '', locationId: '', expectedAt: '', notes: '', lines: [{ itemId: '', orderedQuantity: 1, unitCost: null }],
  };
  receivingOrderId: string | null = null;
  receiptQuantities: Record<string, number> = {};
  movementForm: { itemId: string; locationId: string; movementType: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT'; quantity: number; note: string } = { itemId: '', locationId: '', movementType: 'RECEIPT', quantity: 1, note: '' };
  loading = true;
  saving = false;
  error = '';
  success = '';

  get items(): InventoryItem[] { return this.overview?.items ?? []; }
  get locations(): InventoryLocation[] { return this.overview?.locations ?? []; }
  get movements(): InventoryMovement[] { return this.overview?.movements ?? []; }
  get suppliers(): InventorySupplier[] { return this.overview?.suppliers ?? []; }
  get purchaseOrders(): InventoryPurchaseOrder[] { return this.overview?.purchaseOrders ?? []; }
  get transfers(): InventoryTransfer[] { return this.overview?.transfers ?? []; }
  get lowStockItems(): InventoryItem[] { return this.items.filter((item) => item.reorderLevel > 0 && this.totalStock(item) <= item.reorderLevel); }
  get pendingPurchaseOrders(): InventoryPurchaseOrder[] { return this.purchaseOrders.filter((order) => order.status === 'ORDERED' || order.status === 'PARTIALLY_RECEIVED'); }
  get transferAvailableStock(): number {
    const item = this.items.find(({ id }) => id === this.transferForm.itemId);
    return item ? this.stockAt(item, this.transferForm.fromLocationId) : 0;
  }

  async ngOnInit(): Promise<void> { await this.refresh(); }

  async refresh(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      this.overview = await firstValueFrom(this.api.get<InventoryOverview>('/inventory/admin'));
      if (!this.movementForm.itemId) this.movementForm.itemId = this.items[0]?.id ?? '';
      if (!this.movementForm.locationId) this.movementForm.locationId = this.locations[0]?.id ?? '';
      if (!this.purchaseForm.supplierId) this.purchaseForm.supplierId = this.suppliers[0]?.id ?? '';
      if (!this.purchaseForm.locationId) this.purchaseForm.locationId = this.locations[0]?.id ?? '';
      if (!this.purchaseForm.lines[0]?.itemId) this.purchaseForm.lines[0].itemId = this.items[0]?.id ?? '';
      if (!this.transferForm.itemId) this.transferForm.itemId = this.items[0]?.id ?? '';
      if (!this.transferForm.fromLocationId) this.transferForm.fromLocationId = this.locations[0]?.id ?? '';
      if (!this.transferForm.toLocationId || this.transferForm.toLocationId === this.transferForm.fromLocationId) this.transferForm.toLocationId = this.locations.find(({ id }) => id !== this.transferForm.fromLocationId)?.id ?? '';
    } catch (error: unknown) { this.error = this.apiMessage(error) ?? 'The inventory workspace could not be loaded.'; }
    finally { this.loading = false; this.changes.markForCheck(); }
  }

  totalStock(item: InventoryItem): number { return item.stocks.reduce((sum, stock) => sum + stock.quantity, 0); }

  stockAt(item: InventoryItem, locationId: string): number {
    return item.stocks.find((stock) => stock.locationId === locationId)?.quantity ?? 0;
  }

  movementLabel(type: InventoryMovement['movementType']): string {
    return type === 'TRANSFER_OUT' ? 'TRANSFER OUT' : type === 'TRANSFER_IN' ? 'TRANSFER IN' : type;
  }

  isItemSelected(itemId: string, currentIndex: number): boolean {
    return this.purchaseForm.lines.some((line, index) => index !== currentIndex && line.itemId === itemId);
  }

  async createItem(): Promise<void> {
    await this.submit('Inventory item added.', () => firstValueFrom(this.api.post('/inventory/admin/items', this.itemForm)), () => { this.itemForm = { sku: '', name: '', category: '', unit: 'each', reorderLevel: 0 }; });
  }

  async createLocation(): Promise<void> {
    await this.submit('Storage location added.', () => firstValueFrom(this.api.post('/inventory/admin/locations', this.locationForm)), () => { this.locationForm = { code: '', name: '' }; });
  }

  async recordMovement(): Promise<void> {
    await this.submit('Stock movement recorded.', () => firstValueFrom(this.api.post('/inventory/admin/movements', this.movementForm)), () => { this.movementForm = { ...this.movementForm, quantity: 1, note: '' }; });
  }

  addPurchaseLine(): void {
    if (this.purchaseForm.lines.length < 10) this.purchaseForm.lines.push({ itemId: '', orderedQuantity: 1, unitCost: null });
  }

  removePurchaseLine(index: number): void {
    if (this.purchaseForm.lines.length > 1) this.purchaseForm.lines.splice(index, 1);
  }

  async createSupplier(): Promise<void> {
    await this.submit('Supplier added.', () => firstValueFrom(this.api.post('/inventory/admin/suppliers', this.supplierForm)), () => { this.supplierForm = { code: '', name: '', contactName: '', email: '', phone: '', address: '' }; });
  }

  async createPurchaseOrder(): Promise<void> {
    const payload = {
      ...this.purchaseForm,
      expectedAt: this.purchaseForm.expectedAt || undefined,
      notes: this.purchaseForm.notes.trim() || undefined,
      lines: this.purchaseForm.lines.map((line) => ({ ...line, unitCost: line.unitCost === null ? undefined : Number(line.unitCost) })),
    };
    await this.submit('Purchase order created.', () => firstValueFrom(this.api.post('/inventory/admin/purchase-orders', payload)), () => {
      this.purchaseForm = { supplierId: this.suppliers[0]?.id ?? '', locationId: this.locations[0]?.id ?? '', expectedAt: '', notes: '', lines: [{ itemId: this.items[0]?.id ?? '', orderedQuantity: 1, unitCost: null }] };
    });
  }

  openReceipt(order: InventoryPurchaseOrder): void {
    this.receivingOrderId = this.receivingOrderId === order.id ? null : order.id;
    this.receiptQuantities = Object.fromEntries(order.lines.map((line) => [line.itemId, line.orderedQuantity - line.receivedQuantity]));
  }

  async receivePurchaseOrder(order: InventoryPurchaseOrder): Promise<void> {
    const lines = order.lines
      .map((line) => ({ itemId: line.itemId, quantity: Number(this.receiptQuantities[line.itemId] ?? 0) }))
      .filter(({ quantity }) => Number.isInteger(quantity) && quantity > 0);
    if (!lines.length) { this.error = 'Enter at least one quantity to receive.'; return; }
    await this.submit('Stock received against purchase order.', () => firstValueFrom(this.api.post(`/inventory/admin/purchase-orders/${order.id}/receipts`, { lines })), () => {
      this.receivingOrderId = null;
      this.receiptQuantities = {};
    });
  }

  async cancelPurchaseOrder(order: InventoryPurchaseOrder): Promise<void> {
    await this.submit('Purchase order cancelled.', () => firstValueFrom(this.api.post(`/inventory/admin/purchase-orders/${order.id}/cancel`, {})), () => undefined);
  }

  async createTransfer(): Promise<void> {
    await this.submit('Stock transferred between locations.', () => firstValueFrom(this.api.post('/inventory/admin/transfers', this.transferForm)), () => {
      this.transferForm = { ...this.transferForm, quantity: 1, note: '' };
    });
  }

  async logout(): Promise<void> { await this.sessions.logout(); await this.router.navigateByUrl('/login'); }

  private async submit(message: string, action: () => Promise<unknown>, reset: () => void): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try { await action(); reset(); await this.refresh(); this.success = message; }
    catch (error: unknown) { this.error = this.apiMessage(error) ?? 'The inventory change could not be saved.'; }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  private apiMessage(error: unknown): string | undefined {
    if (typeof error !== 'object' || error === null || !('error' in error)) return undefined;
    const response = error.error;
    return typeof response === 'object' && response !== null && 'message' in response && typeof response.message === 'string' ? response.message : undefined;
  }
}

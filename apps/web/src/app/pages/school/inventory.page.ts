import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

interface InventoryLocation { id: string; code: string; name: string; isActive: boolean; }
interface InventoryStock { locationId: string; quantity: number; location: Pick<InventoryLocation, 'id' | 'code' | 'name'>; }
interface InventoryItem { id: string; sku: string | null; name: string; category: string | null; unit: string; reorderLevel: number; stocks: InventoryStock[]; }
interface InventoryMovement { id: string; movementType: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT'; quantityChange: number; note: string | null; createdAt: string; item: Pick<InventoryItem, 'id' | 'sku' | 'name' | 'unit'>; location: Pick<InventoryLocation, 'id' | 'code' | 'name'>; }
interface InventoryOverview { items: InventoryItem[]; locations: InventoryLocation[]; movements: InventoryMovement[]; }

@Component({
  selector: 'app-school-inventory-page',
  imports: [DatePipe, FormsModule, RouterLink],
  templateUrl: './inventory.page.html',
})
export class SchoolInventoryPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  overview: InventoryOverview | null = null;
  itemForm = { sku: '', name: '', category: '', unit: 'each', reorderLevel: 0 };
  locationForm = { code: '', name: '' };
  movementForm: { itemId: string; locationId: string; movementType: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT'; quantity: number; note: string } = { itemId: '', locationId: '', movementType: 'RECEIPT', quantity: 1, note: '' };
  loading = true;
  saving = false;
  error = '';
  success = '';

  get items(): InventoryItem[] { return this.overview?.items ?? []; }
  get locations(): InventoryLocation[] { return this.overview?.locations ?? []; }
  get movements(): InventoryMovement[] { return this.overview?.movements ?? []; }
  get lowStockItems(): InventoryItem[] { return this.items.filter((item) => item.reorderLevel > 0 && this.totalStock(item) <= item.reorderLevel); }

  async ngOnInit(): Promise<void> { await this.refresh(); }

  async refresh(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      this.overview = await firstValueFrom(this.http.get<InventoryOverview>('/api/v1/school/inventory/admin'));
      if (!this.movementForm.itemId) this.movementForm.itemId = this.items[0]?.id ?? '';
      if (!this.movementForm.locationId) this.movementForm.locationId = this.locations[0]?.id ?? '';
    } catch (error: unknown) { this.error = this.apiMessage(error) ?? 'The inventory workspace could not be loaded.'; }
    finally { this.loading = false; }
  }

  totalStock(item: InventoryItem): number { return item.stocks.reduce((sum, stock) => sum + stock.quantity, 0); }

  stockAt(item: InventoryItem, locationId: string): number {
    return item.stocks.find((stock) => stock.locationId === locationId)?.quantity ?? 0;
  }

  async createItem(): Promise<void> {
    await this.submit('Inventory item added.', () => firstValueFrom(this.http.post('/api/v1/school/inventory/admin/items', this.itemForm)), () => { this.itemForm = { sku: '', name: '', category: '', unit: 'each', reorderLevel: 0 }; });
  }

  async createLocation(): Promise<void> {
    await this.submit('Storage location added.', () => firstValueFrom(this.http.post('/api/v1/school/inventory/admin/locations', this.locationForm)), () => { this.locationForm = { code: '', name: '' }; });
  }

  async recordMovement(): Promise<void> {
    await this.submit('Stock movement recorded.', () => firstValueFrom(this.http.post('/api/v1/school/inventory/admin/movements', this.movementForm)), () => { this.movementForm = { ...this.movementForm, quantity: 1, note: '' }; });
  }

  async logout(): Promise<void> { await this.sessions.logout(); await this.router.navigateByUrl('/login'); }

  private async submit(message: string, action: () => Promise<unknown>, reset: () => void): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try { await action(); reset(); await this.refresh(); this.success = message; }
    catch (error: unknown) { this.error = this.apiMessage(error) ?? 'The inventory change could not be saved.'; }
    finally { this.saving = false; }
  }

  private apiMessage(error: unknown): string | undefined {
    if (typeof error !== 'object' || error === null || !('error' in error)) return undefined;
    const response = error.error;
    return typeof response === 'object' && response !== null && 'message' in response && typeof response.message === 'string' ? response.message : undefined;
  }
}

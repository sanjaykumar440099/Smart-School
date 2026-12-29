import { SidebarService } from '../../../core/navigation/sidebar.service';
import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { FeesService } from '../services/fees.service';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

type FeeTab = 'invoices' | 'setup' | 'pending' | 'refunds';
interface AcademicYear { id: string; name: string; isCurrent: boolean }
interface Section { id: string; name: string }
interface SchoolClass { name: string; sections: Section[] }
interface FeeInstallment { id: string; installmentNumber: number; label: string; amount: number; dueDate: string }
interface FeeStructure {
  id: string;
  name: string;
  totalAmount: number;
  isActive: boolean;
  category: { id: string; code: string; name: string };
  section: null | { id: string; name: string; schoolClass: { name: string } };
  installments: FeeInstallment[];
}
interface FeeCategory { id: string; code: string; name: string; description: string | null }
interface FeeOverview {
  academicYears: AcademicYear[];
  academicYearId: string | null;
  classes: SchoolClass[];
  categories: FeeCategory[];
  structures: FeeStructure[];
  summary: { invoices: number; billed: number; collected: number; outstanding: number; overdueInvoices: number; overdue: number };
  onlinePaymentsAvailable: boolean;
  convenienceFeeStatus: string;
}
interface FeeInvoice {
  id: string;
  invoiceNumber: string;
  installmentNumber: number;
  installmentLabel: string;
  issuedAt: string;
  dueDate: string;
  totalAmount: number;
  paidAmount: number;
  balance: number;
  status: string;
  displayStatus: string;
  student: { id: string; admissionNumber: string; firstName: string; middleName: string | null; lastName: string };
  academicYear: { id: string; name: string };
  items: { categoryName: string; feeName: string; amount: number }[];
}
interface FeeRefund { id: string; refundNumber: string; amount: number; reason: string; referenceNumber: string | null; refundedAt: string }
interface FeePayment {
  id: string;
  receiptNumber: string;
  amount: number;
  refundedAmount: number;
  method: string;
  status: string;
  referenceNumber: string | null;
  note: string | null;
  receivedAt: string;
  refunds: FeeRefund[];
}
interface FeeAdjustment { id: string; amount: number; reason: string; createdAt: string }
interface FeeInvoiceDetail extends FeeInvoice { payments: FeePayment[]; adjustments: FeeAdjustment[] }
interface FeeRefundRequest {
  id: string;
  paymentId: string;
  amount: number;
  reason: string;
  referenceNumber: string | null;
  status: string;
  requestedBy: string;
  createdAt: string;
  payment: {
    id: string;
    amount: number;
    refundedAmount: number;
    invoice: { invoiceNumber: string; student: { admissionNumber: string; firstName: string; lastName: string } };
  };
}
interface FeePageResult { items: FeeInvoice[]; page: number; pageSize: number; total: number; totalPages: number }
interface FeeReceipt { receiptNumber: string; amount: number; refundedAmount: number; method: string; referenceNumber: string | null; receivedAt: string; invoice: FeeInvoiceDetail }

@Component({
  selector: 'app-fees-page',
  imports: [TranslatePipe, CurrencyPipe, DatePipe, FormsModule],
  templateUrl: './fees.page.html',

  styleUrl: './fees.page.scss',
})
export class FeesPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly api = inject(FeesService);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly Math = Math;
  private readonly branding = inject(TenantBrandingService);
  get schoolName() { return this.branding.schoolName(); }
  private readonly nav = inject(SidebarService);
  currentUserId = '';
  permissions: string[] = [];
  refundRequests: FeeRefundRequest[] = [];
  refundReviewNotes: Record<string, string> = {};
  overview: FeeOverview | null = null;
  invoiceResult: FeePageResult | null = null;
  pendingResult: FeePageResult | null = null;
  selectedYearId = '';
  selectedSectionId = '';
  tab: FeeTab = 'invoices';
  search = '';
  statusFilter = '';
  page = 1;
  loading = true;
  invoiceLoading = false;
  pendingLoading = false;
  invoiceDetailLoading = false;
  saving = false;
  error = '';
  success = '';
  generateOpen = false;
  generateInstallmentNumber = 0;
  selectedInvoice: FeeInvoiceDetail | null = null;
  paymentOpen = false;
  adjustmentOpen = false;
  adjustmentForm: { direction: 'CHARGE' | 'CREDIT'; amount: number; reason: string } = { direction: 'CHARGE', amount: 0, reason: '' };
  paymentForm = { amount: 0, method: 'CASH', referenceNumber: '', note: '' };
  refundPayment: FeePayment | null = null;
  refundForm = { amount: 0, reason: '', referenceNumber: '' };
  receipt: FeeReceipt | null = null;
  categoryForm = { code: '', name: '', description: '' };
  structureForm: {
    academicYearId: string; categoryId: string; sectionId: string; name: string; totalAmount: number;
    installments: { label: string; amount: number; dueDate: string }[];
  } = { academicYearId: '', categoryId: '', sectionId: '', name: '', totalAmount: 0, installments: [{ label: 'Annual', amount: 0, dueDate: '' }] };
  private searchTimer?: ReturnType<typeof setTimeout>;

  get canManageFees(): boolean { return this.permissions.includes('school:fees:manage'); }
  get canRequestRefunds(): boolean { return this.permissions.includes('school:fees:refund:request'); }
  get canApproveRefunds(): boolean { return this.permissions.includes('school:fees:refund:approve'); }

  get selectedYearName(): string { return this.overview?.academicYears.find(({ id }) => id === this.selectedYearId)?.name ?? ''; }
  get availableInstallments(): { number: number; label: string; dueDate: string }[] {
    const installments = this.overview?.structures
      .filter(({ isActive, section }) => isActive && (!section || section.id === this.selectedSectionId))
      .flatMap(({ installments: rows }) => rows) ?? [];
    const byNumber = new Map<number, { number: number; label: string; dueDate: string }>();
    for (const installment of installments) {
      if (!byNumber.has(installment.installmentNumber)) byNumber.set(installment.installmentNumber, { number: installment.installmentNumber, label: installment.label, dueDate: installment.dueDate });
    }
    return [...byNumber.values()].sort((left, right) => left.number - right.number);
  }

  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      this.currentUserId = this.sessions.session()?.userId ?? '';
      this.permissions = this.nav.data()?.permissions ?? [];
      await this.loadOverview();
      if (this.selectedYearId) await this.loadInvoices();
      if (this.canApproveRefunds) await this.loadRefundRequests();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Fee management information could not be loaded.');
    } finally { this.loading = false; this.changes.markForCheck(); }
  }

  async loadOverview(): Promise<void> {
    const params = this.selectedYearId ? new HttpParams().set('academicYearId', this.selectedYearId) : new HttpParams();
    this.overview = await firstValueFrom(this.api.get<FeeOverview>('/fees', { params }));
    if (!this.selectedYearId && this.overview.academicYearId) this.selectedYearId = this.overview.academicYearId;
    if (!this.structureForm.academicYearId) this.structureForm.academicYearId = this.selectedYearId;
  }

  async refresh(): Promise<void> {
    try {
      await this.loadOverview();
      await this.loadInvoices();
      if (this.tab === 'pending') await this.loadPending();
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Fee information could not be refreshed.'); } finally {
      this.changes.markForCheck();
    }
  }

  async onYearChanged(): Promise<void> {
    this.page = 1;
    this.structureForm.academicYearId = this.selectedYearId;
    this.selectedSectionId = '';
    try { await this.loadOverview(); await this.loadInvoices(); if (this.tab === 'pending') await this.loadPending(); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'The selected academic year could not be loaded.'); } finally {
      this.changes.markForCheck();
    }
  }

  async onSectionChanged(): Promise<void> { this.page = 1; await this.loadInvoices(); if (this.tab === 'pending') await this.loadPending(); }

  async selectTab(tab: FeeTab): Promise<void> {
    this.tab = tab;
    if (tab === 'pending') await this.loadPending();
    if (tab === 'setup') await this.loadOverview();
    if (tab === 'refunds') await this.loadRefundRequests();
  }

  async loadRefundRequests(): Promise<void> {
    if (!this.canApproveRefunds) return;
    try {
      this.refundRequests = await firstValueFrom(this.api.get<FeeRefundRequest[]>('/fees/refund-requests'));
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Refund requests could not be loaded.'); } finally {
      this.changes.markForCheck();
    }
  }

  async reviewRefund(refundRequest: FeeRefundRequest, decision: 'approve' | 'reject'): Promise<void> {
    const reason = this.refundReviewNotes[refundRequest.id]?.trim();
    if (!reason) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post(`/fees/refund-requests/${refundRequest.id}/${decision}`, { reason }));
      await this.loadRefundRequests();
      if (this.selectedInvoice) await this.reloadSelectedInvoice();
      await this.refreshSummary();
      this.success = decision === 'approve' ? 'Refund approved and recorded in the fee ledger.' : 'Refund request rejected.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The refund request could not be reviewed.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  onSearchChanged(): void {
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => { this.page = 1; void this.loadInvoices(); }, 250);
  }

  async loadInvoices(): Promise<void> {
    if (!this.selectedYearId) { this.invoiceResult = null; return; }
    this.invoiceLoading = true;
    let params = new HttpParams().set('academicYearId', this.selectedYearId).set('page', this.page).set('pageSize', 25);
    if (this.selectedSectionId) params = params.set('sectionId', this.selectedSectionId);
    if (this.search.trim()) params = params.set('search', this.search.trim());
    if (this.statusFilter) params = params.set('status', this.statusFilter);
    try { this.invoiceResult = await firstValueFrom(this.api.get<FeePageResult>('/fees/invoices', { params })); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'Fee invoices could not be loaded.'); }
    finally { this.invoiceLoading = false; this.changes.markForCheck(); }
  }

  async loadPending(): Promise<void> {
    if (!this.selectedYearId) { this.pendingResult = null; return; }
    this.pendingLoading = true;
    let params = new HttpParams().set('academicYearId', this.selectedYearId).set('page', 1).set('pageSize', 100);
    if (this.selectedSectionId) params = params.set('sectionId', this.selectedSectionId);
    try { this.pendingResult = await firstValueFrom(this.api.get<FeePageResult>('/fees/reports/pending', { params })); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'The pending-fee report could not be loaded.'); }
    finally { this.pendingLoading = false; this.changes.markForCheck(); }
  }

  async changePage(delta: number): Promise<void> { this.page = Math.max(1, this.page + delta); await this.loadInvoices(); }

  async createCategory(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post('/fees/categories', this.categoryForm));
      this.categoryForm = { code: '', name: '', description: '' };
      await this.loadOverview();
      this.success = 'Fee category added.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Fee category could not be added.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  addInstallment(): void {
    const next = this.structureForm.installments.length + 1;
    this.structureForm.installments.push({ label: `Installment ${next}`, amount: 0, dueDate: '' });
  }

  removeInstallment(index: number): void {
    this.structureForm.installments.splice(index, 1);
    this.structureForm.installments.forEach((item, itemIndex) => { if (!item.label.trim()) item.label = `Installment ${itemIndex + 1}`; });
  }

  async createStructure(): Promise<void> {
    this.saving = true;
    this.error = '';
    const payload = {
      academicYearId: this.structureForm.academicYearId,
      categoryId: this.structureForm.categoryId,
      ...(this.structureForm.sectionId ? { sectionId: this.structureForm.sectionId } : {}),
      name: this.structureForm.name,
      totalAmount: Number(this.structureForm.totalAmount),
      installments: this.structureForm.installments.map((installment, index) => ({ installmentNumber: index + 1, ...installment, amount: Number(installment.amount) })),
    };
    try {
      await firstValueFrom(this.api.post('/fees/structures', payload));
      this.selectedYearId = payload.academicYearId;
      this.structureForm = { academicYearId: payload.academicYearId, categoryId: '', sectionId: '', name: '', totalAmount: 0, installments: [{ label: 'Annual', amount: 0, dueDate: '' }] };
      await this.loadOverview();
      this.success = 'Fee structure saved with its installment schedule.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Fee structure could not be saved. Check that installment amounts equal the total.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async deactivateStructure(structure: FeeStructure): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post(`/fees/structures/${structure.id}/deactivate`, {}));
      await this.loadOverview();
      this.success = `${structure.name} was deactivated. Already-issued invoices remain unchanged.`;
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The fee structure could not be deactivated.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  openGenerateModal(): void {
    this.error = '';
    this.generateInstallmentNumber = this.availableInstallments[0]?.number ?? 0;
    this.generateOpen = true;
  }

  async generateInvoices(): Promise<void> {
    if (!this.selectedYearId || !this.selectedSectionId || !this.generateInstallmentNumber) return;
    this.saving = true;
    this.error = '';
    try {
      const result = await firstValueFrom(this.api.post<{ invoicesCreated: number; alreadyInvoiced: number }>('/fees/invoices/generate', {
        academicYearId: this.selectedYearId,
        sectionId: this.selectedSectionId,
        installmentNumber: this.generateInstallmentNumber,
      }));
      this.generateOpen = false;
      this.success = `${result.invoicesCreated} invoice(s) issued; ${result.alreadyInvoiced} existing invoice(s) skipped.`;
      await this.loadOverview();
      await this.loadInvoices();
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Invoices could not be generated.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async openInvoice(invoice: FeeInvoice): Promise<void> {
    this.selectedInvoice = { ...invoice, payments: [], adjustments: [] };
    this.invoiceDetailLoading = true;
    try { this.selectedInvoice = await firstValueFrom(this.api.get<FeeInvoiceDetail>(`/fees/invoices/${invoice.id}`)); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'Invoice details could not be loaded.'); this.selectedInvoice = null; }
    finally { this.invoiceDetailLoading = false; this.changes.markForCheck(); }
  }

  closeInvoice(): void { this.selectedInvoice = null; this.paymentOpen = false; }

  openPayment(): void {
    if (!this.selectedInvoice) return;
    this.paymentForm = { amount: this.selectedInvoice.balance, method: 'CASH', referenceNumber: '', note: '' };
    this.paymentOpen = true;
  }

  async recordPayment(): Promise<void> {
    if (!this.selectedInvoice) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post(`/fees/invoices/${this.selectedInvoice.id}/payments`, this.paymentForm, { headers: { 'Idempotency-Key': crypto.randomUUID() } }));
      this.paymentOpen = false;
      await this.reloadSelectedInvoice();
      await this.refreshSummary();
      this.success = 'Payment recorded and receipt number created.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The payment could not be recorded.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  openAdjustment(): void {
    this.adjustmentForm = { direction: 'CHARGE', amount: 0, reason: '' };
    this.adjustmentOpen = true;
  }

  async adjustInvoice(): Promise<void> {
    if (!this.selectedInvoice) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post(`/fees/invoices/${this.selectedInvoice.id}/adjustments`, this.adjustmentForm, {
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      }));
      this.adjustmentOpen = false;
      await this.reloadSelectedInvoice();
      await this.refreshSummary();
      this.success = 'Invoice adjustment saved to the audit ledger.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The invoice adjustment could not be saved.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  openRefund(payment: FeePayment): void {
    this.refundPayment = payment;
    this.refundForm = { amount: payment.amount - payment.refundedAmount, reason: '', referenceNumber: '' };
  }

  async recordRefund(): Promise<void> {
    if (!this.refundPayment) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post(`/fees/payments/${this.refundPayment.id}/refund-requests`, this.refundForm, { headers: { 'Idempotency-Key': crypto.randomUUID() } }));
      this.refundPayment = null;
      if (this.canApproveRefunds) await this.loadRefundRequests();
      this.success = 'Refund request submitted. Another school member must approve it before the fee ledger changes.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The refund request could not be submitted.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async printReceipt(paymentId: string): Promise<void> {
    try {
      this.receipt = await firstValueFrom(this.api.get<FeeReceipt>(`/fees/payments/${paymentId}/receipt`));
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Receipt details could not be loaded.'); } finally {
      this.changes.markForCheck();
    }
  }

  windowPrint(): void { window.print(); }

  prettyStatus(value: string): string { return value.toLowerCase().replaceAll('_', ' ').replace(/w/g, (letter) => letter.toUpperCase()); }

  async logout(): Promise<void> { await this.sessions.logout(); await this.router.navigateByUrl('/login'); }

  private async reloadSelectedInvoice(): Promise<void> {
    if (!this.selectedInvoice) return;
    this.selectedInvoice = await firstValueFrom(this.api.get<FeeInvoiceDetail>(`/fees/invoices/${this.selectedInvoice.id}`));
  }

  private async refreshSummary(): Promise<void> { await this.loadOverview(); await this.loadInvoices(); if (this.tab === 'pending') await this.loadPending(); }

  private apiMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const response = error.error;
      if (typeof response === 'object' && response !== null && 'message' in response) {
        const message = response.message;
        if (typeof message === 'string') return message;
        if (Array.isArray(message) && message.every((item) => typeof item === 'string')) return message.join(' ');
      }
    }
    return fallback;
  }
}

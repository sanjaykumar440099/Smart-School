import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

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
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink],
  template: `
    <div class="fees-workspace">
      <aside class="fees-sidebar">
        <a class="brand" routerLink="/school/dashboard"><span class="brand-mark">S</span><span><b>Smart School</b><small>ADMIN PORTAL</small></span></a>
        <div class="school-card"><span class="school-mark">{{ schoolName.charAt(0) || 'S' }}</span><span><b>{{ schoolName }}</b><small>School workspace</small></span></div>
        <p class="nav-heading">WORKSPACE</p>
        <nav aria-label="School navigation">
          <a routerLink="/school/dashboard">⌂ <span>Overview</span></a>
          <a routerLink="/school/students">♙ <span>Students</span></a>
          <a routerLink="/school/staff">♧ <span>Teachers &amp; staff</span></a>
          <a routerLink="/school/attendance">◷ <span>Attendance</span></a>
          <a class="selected" routerLink="/school/fees">▤ <span>Fees</span></a>
          <a routerLink="/school/examinations">▧ <span>Examinations</span></a>
          <a routerLink="/school/learning">✎ <span>Homework &amp; learning</span></a>
        </nav>
        <div class="sidebar-bottom"><div class="setup-hint"><span>₹</span><b>Fee ledger</b><small>Set up academic-year fees, issue invoices, and record school payments.</small></div><button class="signout" type="button" (click)="logout()"><span class="user-mark">SA</span><span><b>School administrator</b><small>Sign out of workspace</small></span><i>⋯</i></button></div>
      </aside>

      <main class="fees-main">
        <header class="topbar"><div class="crumb">School workspace <span>/</span> <b>Fee management</b></div><span class="school-name">{{ schoolName }}</span></header>
        <section class="content">
          @if (error) { <div class="error-banner" role="alert"><span>!</span>{{ error }}<button type="button" aria-label="Dismiss" (click)="error = ''">×</button></div> }
          @if (success) { <div class="success-banner" role="status"><span>✓</span>{{ success }}<button type="button" aria-label="Dismiss" (click)="success = ''">×</button></div> }
          @if (loading) { <div class="loading-state"><span class="spinner"></span>Loading the school fee workspace…</div> }

          <div class="heading"><div><p class="eyebrow">SCHOOL FINANCE</p><h1>Fee management</h1><p>Configure fee schedules, issue installment invoices, and keep a school-side payment ledger.</p></div><button class="primary-button" type="button" (click)="openGenerateModal()" [disabled]="!selectedYearId || !selectedSectionId || loading">＋ Generate invoices</button></div>

          <div class="compliance-note"><strong>Online UPI collection is not enabled.</strong><span>Only record payments the school has already received and verified. No gateway order or convenience fee is created here.</span></div>

          @if (overview) {
            <div class="scope-bar"><label>Academic year<select name="academicYear" [(ngModel)]="selectedYearId" (ngModelChange)="onYearChanged()"><option value="">Select academic year</option>@for (year of overview.academicYears; track year.id) { <option [value]="year.id">{{ year.name }}{{ year.isCurrent ? ' · Current' : '' }}</option> }</select></label><label>Class &amp; section<select name="feeSection" [(ngModel)]="selectedSectionId" (ngModelChange)="onSectionChanged()"><option value="">Select section</option>@for (schoolClass of overview.classes; track schoolClass.name) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label><span class="scope-note">Invoices are generated for active students in one section.</span><button class="refresh-button" type="button" title="Refresh fee data" (click)="refresh()">↻</button></div>

            <section class="stats-grid" aria-label="Fee collection totals"><article class="stat"><span>Invoices issued</span><b>{{ overview.summary.invoices }}</b><small>{{ selectedYearName || 'Select an academic year' }}</small></article><article class="stat billed"><span>Total billed</span><b>{{ overview.summary.billed | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b><small>Excludes cancelled invoices</small></article><article class="stat collected"><span>Recorded as collected</span><b>{{ overview.summary.collected | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b><small>Manual school-side entries only</small></article><article class="stat outstanding"><span>Pending balance</span><b>{{ overview.summary.outstanding | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b><small>{{ overview.summary.overdueInvoices }} overdue · {{ overview.summary.overdue | currency:'INR':'symbol':'1.0-0':'en-IN' }}</small></article></section>

            <div class="mode-tabs" role="tablist" aria-label="Fee management views"><button type="button" role="tab" [attr.aria-selected]="tab === 'invoices'" [class.active]="tab === 'invoices'" (click)="selectTab('invoices')">Invoices &amp; payments</button><button type="button" role="tab" [attr.aria-selected]="tab === 'setup'" [class.active]="tab === 'setup'" (click)="selectTab('setup')">Fee setup</button><button type="button" role="tab" [attr.aria-selected]="tab === 'pending'" [class.active]="tab === 'pending'" (click)="selectTab('pending')">Pending fee report</button>@if (canApproveRefunds) { <button type="button" role="tab" [attr.aria-selected]="tab === 'refunds'" [class.active]="tab === 'refunds'" (click)="selectTab('refunds')">Refund approvals @if (refundRequests.length) { <small>{{ refundRequests.length }}</small> }</button> }</div>

            @if (tab === 'invoices') {
              <section class="table-card"><header class="card-head"><div><h2>Student fee invoices</h2><p>Installment invoices and their remaining balances.</p></div><div class="filters"><label class="search-box"><span>⌕</span><input name="invoiceSearch" type="search" placeholder="Search student or invoice" [(ngModel)]="search" (ngModelChange)="onSearchChanged()" /></label><select name="invoiceStatus" [(ngModel)]="statusFilter" (ngModelChange)="loadInvoices()"><option value="">All statuses</option><option value="ISSUED">Issued</option><option value="PARTIALLY_PAID">Partially paid</option><option value="PAID">Paid</option><option value="OVERDUE">Overdue</option></select></div></header>
                <div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>INVOICE</th><th>INSTALLMENT</th><th>DUE DATE</th><th>AMOUNT</th><th>PAID</th><th>BALANCE</th><th>STATUS</th><th></th></tr></thead><tbody>
                  @if (invoiceLoading) { <tr><td colspan="9"><div class="empty"><span class="spinner"></span><b>Loading fee invoices</b></div></td></tr> }
                  @else if (!invoiceResult?.items?.length) { <tr><td colspan="9"><div class="empty"><span class="empty-icon">₹</span><b>{{ selectedSectionId ? 'No invoices for this section yet' : 'Select an academic year and section' }}</b><small>{{ selectedSectionId ? 'Create fee categories and structures, then generate invoices for an installment.' : 'Choose a year and section to review invoices.' }}</small>@if (selectedSectionId) { <button class="secondary-button" type="button" (click)="selectTab('setup')">Set up fee schedules</button> }</div></td></tr> }
                  @else { @for (invoice of invoiceResult.items; track invoice.id) {
                    <tr><td><strong>{{ invoice.student.firstName }} {{ invoice.student.middleName ? invoice.student.middleName + ' ' : '' }}{{ invoice.student.lastName }}</strong><small>{{ invoice.student.admissionNumber }}</small></td><td><code>{{ invoice.invoiceNumber }}</code></td><td>{{ invoice.installmentLabel }}<small>{{ invoice.academicYear.name }}</small></td><td>{{ invoice.dueDate | date:'d MMM yyyy' }}</td><td>{{ invoice.totalAmount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</td><td>{{ invoice.paidAmount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</td><td><strong>{{ invoice.balance | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></td><td><span class="status-badge" [class]="'status-badge ' + invoice.displayStatus.toLowerCase()">{{ prettyStatus(invoice.displayStatus) }}</span></td><td><button class="row-action" type="button" (click)="openInvoice(invoice)">Manage</button></td></tr>
                  } }
                </tbody></table></div>
                <footer class="table-footer"><span>Showing <strong>{{ invoiceResult?.total ? ((invoiceResult!.page - 1) * invoiceResult!.pageSize + 1) : 0 }}–{{ Math.min((invoiceResult?.page ?? 1) * (invoiceResult?.pageSize ?? 25), invoiceResult?.total ?? 0) }}</strong> of <strong>{{ invoiceResult?.total ?? 0 }}</strong> invoices</span><div class="pagination"><button type="button" [disabled]="(invoiceResult?.page ?? 1) <= 1 || invoiceLoading" (click)="changePage(-1)">← Previous</button><span>Page {{ invoiceResult?.page ?? 1 }} of {{ invoiceResult?.totalPages || 1 }}</span><button type="button" [disabled]="(invoiceResult?.page ?? 1) >= (invoiceResult?.totalPages ?? 1) || invoiceLoading" (click)="changePage(1)">Next →</button></div></footer>
              </section>
            }

            @if (tab === 'pending') {
              <section class="table-card"><header class="card-head"><div><h2>Pending fee balances</h2><p>Outstanding and overdue amounts by student and invoice.</p></div><button class="secondary-button" type="button" (click)="loadPending()" [disabled]="pendingLoading">Refresh report</button></header>
                <div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>INVOICE</th><th>INSTALLMENT</th><th>DUE DATE</th><th>INVOICED</th><th>PAID</th><th>OUTSTANDING</th><th>STATUS</th><th></th></tr></thead><tbody>
                  @if (pendingLoading) { <tr><td colspan="9"><div class="empty"><span class="spinner"></span><b>Preparing pending-fee report</b></div></td></tr> }
                  @else if (!pendingResult?.items?.length) { <tr><td colspan="9"><div class="empty"><span class="empty-icon">✓</span><b>No pending fees</b><small>There are no outstanding invoices for the selected scope.</small></div></td></tr> }
                  @else { @for (invoice of pendingResult.items; track invoice.id) { <tr><td><strong>{{ invoice.student.firstName }} {{ invoice.student.lastName }}</strong><small>{{ invoice.student.admissionNumber }}</small></td><td><code>{{ invoice.invoiceNumber }}</code></td><td>{{ invoice.installmentLabel }}</td><td>{{ invoice.dueDate | date:'d MMM yyyy' }}</td><td>{{ invoice.totalAmount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</td><td>{{ invoice.paidAmount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</td><td><strong>{{ invoice.balance | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></td><td><span class="status-badge" [class]="'status-badge ' + invoice.displayStatus.toLowerCase()">{{ prettyStatus(invoice.displayStatus) }}</span></td><td><button class="row-action" type="button" (click)="openInvoice(invoice)">Manage</button></td></tr> } }
                </tbody></table></div><footer class="table-footer"><span>{{ pendingResult?.total ?? 0 }} pending invoices</span></footer>
              </section>
            }

            @if (tab === 'refunds' && canApproveRefunds) {
              <section class="table-card"><header class="card-head"><div><h2>Refund approval queue</h2><p>Approval is recorded only by a different school member from the requester.</p></div><button class="refresh-button" type="button" title="Refresh refund requests" (click)="loadRefundRequests()">↻</button></header>
                @if (!refundRequests.length) { <div class="empty"><span class="empty-icon">✓</span><b>No refund requests are waiting</b><small>New requests from school members will appear here.</small></div> }
                @for (refundRequest of refundRequests; track refundRequest.id) { <article class="payment-row"><div class="payment-top"><div><b>{{ refundRequest.payment.invoice.student.firstName }} {{ refundRequest.payment.invoice.student.lastName }}</b><small>{{ refundRequest.payment.invoice.student.admissionNumber }} · {{ refundRequest.payment.invoice.invoiceNumber }} · Requested {{ refundRequest.createdAt | date:'medium' }}</small></div><strong>{{ refundRequest.amount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div><p>{{ refundRequest.reason }} @if (refundRequest.referenceNumber) { · Reference: {{ refundRequest.referenceNumber }} }</p>@if (refundRequest.requestedBy === currentUserId) { <p class="refund-line">You submitted this request. A different school member must review it.</p> } @else { <label>Decision note<input [name]="'refund-review-' + refundRequest.id" maxlength="300" required [(ngModel)]="refundReviewNotes[refundRequest.id]" placeholder="Reason for approval or rejection" /></label><div class="payment-actions"><button class="primary-button" type="button" [disabled]="saving || !refundReviewNotes[refundRequest.id]?.trim()" (click)="reviewRefund(refundRequest, 'approve')">Approve and record</button><button class="text-button refund-action" type="button" [disabled]="saving || !refundReviewNotes[refundRequest.id]?.trim()" (click)="reviewRefund(refundRequest, 'reject')">Reject request</button></div> }</article> }
              </section>
            }

            @if (tab === 'setup') {
              <div class="setup-grid">
                <section class="setup-card"><header class="card-head"><div><p class="eyebrow">FEE CATEGORIES</p><h2>Categories</h2><p>Examples: tuition, transport, library, or examination.</p></div></header><form class="category-form" (ngSubmit)="createCategory()"><label>Category code<input name="categoryCode" required minlength="2" maxlength="40" [(ngModel)]="categoryForm.code" placeholder="TUITION" /></label><label>Category name<input name="categoryName" required minlength="2" maxlength="100" [(ngModel)]="categoryForm.name" placeholder="Tuition fee" /></label><label>Description <span>Optional</span><input name="categoryDescription" maxlength="300" [(ngModel)]="categoryForm.description" placeholder="What this fee covers" /></label><button class="primary-button" type="submit" [disabled]="saving">{{ saving ? 'Saving…' : 'Add category' }}</button></form><div class="category-list">@for (category of overview.categories; track category.id) { <span><b>{{ category.name }}</b><small>{{ category.code }}</small></span> } @if (!overview.categories.length) { <p class="empty-inline">Add the first category to create a schedule.</p> }</div></section>

                <section class="setup-card"><header class="card-head"><div><p class="eyebrow">ACADEMIC-YEAR FEE CONFIGURATION</p><h2>Fee structures</h2><p>Each installment set must add up to the structure's total.</p></div></header>
                  <form class="structure-form" (ngSubmit)="createStructure()"><div class="form-grid"><label>Academic year<select name="structureYear" required [(ngModel)]="structureForm.academicYearId"><option value="">Choose year</option>@for (year of overview.academicYears; track year.id) { <option [value]="year.id">{{ year.name }}</option> }</select></label><label>Category<select name="structureCategory" required [(ngModel)]="structureForm.categoryId"><option value="">Choose category</option>@for (category of overview.categories; track category.id) { <option [value]="category.id">{{ category.name }}</option> }</select></label><label>Class &amp; section<select name="structureSection" [(ngModel)]="structureForm.sectionId"><option value="">All sections</option>@for (schoolClass of overview.classes; track schoolClass.name) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label><label>Structure name<input name="structureName" required maxlength="120" [(ngModel)]="structureForm.name" placeholder="Tuition 2026–27" /></label><label>Total amount<input name="totalAmount" type="number" min="0.01" step="0.01" required [(ngModel)]="structureForm.totalAmount" /></label></div>
                    <div class="installment-heading"><strong>Installments</strong><button type="button" class="text-button" (click)="addInstallment()" [disabled]="structureForm.installments.length >= 24">＋ Add installment</button></div>
                    @for (installment of structureForm.installments; track $index; let index = $index) { <div class="installment-row"><span class="installment-number">{{ index + 1 }}</span><label>Label<input [name]="'installment-label-' + index" required maxlength="80" [(ngModel)]="installment.label" /></label><label>Amount<input [name]="'installment-amount-' + index" type="number" min="0.01" step="0.01" required [(ngModel)]="installment.amount" /></label><label>Due date<input [name]="'installment-date-' + index" type="date" required [(ngModel)]="installment.dueDate" /></label>@if (structureForm.installments.length > 1) { <button class="remove-button" type="button" [attr.aria-label]="'Remove installment ' + (index + 1)" (click)="removeInstallment(index)">×</button> }</div> }
                    <button class="primary-button" type="submit" [disabled]="saving || !overview.categories.length">{{ saving ? 'Saving…' : 'Save fee structure' }}</button>
                  </form>
                  <div class="structure-list">@for (structure of overview.structures; track structure.id) { <article><div><b>{{ structure.name }} @if (!structure.isActive) { <span class="inactive-label">Inactive</span> }</b><small>{{ structure.category.name }} · {{ structure.section ? structure.section.schoolClass.name + ' · ' + structure.section.name : 'All sections' }}</small></div><div class="structure-actions"><strong>{{ structure.totalAmount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong>@if (structure.isActive) { <button class="text-button deactivate-button" type="button" (click)="deactivateStructure(structure)">Deactivate</button> }</div><div class="installment-chips">@for (installment of structure.installments; track installment.id) { <span>{{ installment.label }} · {{ installment.amount | currency:'INR':'symbol':'1.0-0':'en-IN' }} · due {{ installment.dueDate | date:'d MMM' }}</span> }</div></article> } @if (!overview.structures.length) { <p class="empty-inline">No fee structures exist for {{ selectedYearName || 'this academic year' }} yet.</p> }</div>
                </section>
              </div>
            }
          }
        </section>
      </main>
    </div>

    @if (generateOpen && overview) { <div class="modal-backdrop" (click)="generateOpen = false" role="presentation"><section class="modal-card" role="dialog" aria-modal="true" aria-labelledby="generate-title" (click)="$event.stopPropagation()"><header class="modal-heading"><div><p class="eyebrow">INSTALLMENT INVOICES</p><h2 id="generate-title">Generate student invoices</h2><p>One invoice will be issued for each active student in the selected section.</p></div><button class="modal-close" type="button" aria-label="Close" (click)="generateOpen = false">×</button></header><form (ngSubmit)="generateInvoices()"><label>Installment<select name="generateInstallment" required [(ngModel)]="generateInstallmentNumber"><option [ngValue]="0">Select installment</option>@for (installment of availableInstallments; track installment.number) { <option [ngValue]="installment.number">{{ installment.label }} · {{ installment.dueDate | date:'d MMM yyyy' }}</option> }</select></label>@if (!availableInstallments.length) { <p class="form-hint">No fee schedules with installments exist for this year yet. Create a fee structure first.</p> }<div class="compliance-note compact"><strong>Invoices are generated once per student, year, and installment.</strong><span>Running this again skips students already invoiced for that installment.</span></div><footer><button class="secondary-button" type="button" (click)="generateOpen = false">Cancel</button><button class="primary-button" type="submit" [disabled]="saving || !generateInstallmentNumber || !availableInstallments.length">{{ saving ? 'Generating…' : 'Generate invoices' }}</button></footer></form></section></div> }

    @if (selectedInvoice) { <div class="modal-backdrop" (click)="closeInvoice()" role="presentation"><section class="modal-card invoice-modal" role="dialog" aria-modal="true" aria-labelledby="invoice-title" (click)="$event.stopPropagation()"><header class="modal-heading"><div><p class="eyebrow">{{ selectedInvoice.invoiceNumber }} · {{ selectedInvoice.academicYear.name }}</p><h2 id="invoice-title">{{ selectedInvoice.student.firstName }} {{ selectedInvoice.student.lastName }}</h2><p>{{ selectedInvoice.student.admissionNumber }} · {{ selectedInvoice.installmentLabel }}</p></div><button class="modal-close" type="button" aria-label="Close" (click)="closeInvoice()">×</button></header>
        @if (invoiceDetailLoading) { <div class="empty"><span class="spinner"></span><b>Loading invoice ledger</b></div> } @else {
          <div class="invoice-summary"><div><span>Invoice total</span><strong>{{ selectedInvoice.totalAmount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div><div><span>Paid</span><strong>{{ selectedInvoice.paidAmount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div><div><span>Balance</span><strong>{{ selectedInvoice.balance | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div></div>
          <div class="detail-items">@for (item of selectedInvoice.items; track item.categoryName + item.feeName) { <div><span>{{ item.categoryName }} <small>{{ item.feeName }}</small></span><b>{{ item.amount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b></div> }</div>
          @if (selectedInvoice.balance > 0 && selectedInvoice.status !== 'CANCELLED') { <button class="primary-button action-wide" type="button" (click)="openPayment()">＋ Record received payment</button> }
          @if (canManageFees && selectedInvoice.status !== 'CANCELLED') { <button class="secondary-button action-wide" type="button" (click)="openAdjustment()">Add audited invoice adjustment</button> }
          @if (selectedInvoice.adjustments.length) { <h3 class="ledger-title">Invoice adjustments</h3>@for (adjustment of selectedInvoice.adjustments; track adjustment.id) { <article class="payment-row"><div class="payment-top"><b>{{ adjustment.createdAt | date:'d MMM yyyy, h:mm a' }}</b><strong>{{ adjustment.amount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div><small>{{ adjustment.reason }} · positive adds a charge, negative records a credit</small></article> } }
          <h3 class="ledger-title">Payment ledger</h3>
          @if (!selectedInvoice.payments.length) { <p class="empty-inline">No payments have been recorded against this invoice.</p> }
          @for (payment of selectedInvoice.payments; track payment.id) { <article class="payment-row"><div class="payment-top"><div><b>{{ payment.receiptNumber }}</b><small>{{ payment.receivedAt | date:'d MMM yyyy, h:mm a' }} · {{ prettyStatus(payment.method) }}</small></div><strong>{{ payment.amount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div>@if (payment.referenceNumber) { <p class="reference-line">Reference: {{ payment.referenceNumber }}</p> }@if (payment.refundedAmount > 0) { <p class="refund-line">Refunded {{ payment.refundedAmount | currency:'INR':'symbol':'1.0-0':'en-IN' }} · {{ prettyStatus(payment.status) }}</p> }<div class="payment-actions"><button class="row-action" type="button" (click)="printReceipt(payment.id)">View / print receipt</button>@if (canRequestRefunds && payment.amount > payment.refundedAmount) { <button class="text-button refund-action" type="button" (click)="openRefund(payment)">Request refund</button> }</div>@for (refund of payment.refunds; track refund.id) { <small class="refund-item">{{ refund.refundNumber }} · {{ refund.amount | currency:'INR':'symbol':'1.0-0':'en-IN' }} · {{ refund.reason }}</small> }</article> }
        }
      </section></div> }

    @if (adjustmentOpen && selectedInvoice) { <div class="modal-backdrop nested" (click)="adjustmentOpen = false" role="presentation"><section class="modal-card compact-modal" role="dialog" aria-modal="true" aria-labelledby="adjustment-title" (click)="$event.stopPropagation()"><header class="modal-heading"><div><p class="eyebrow">AUDITED INVOICE CHANGE</p><h2 id="adjustment-title">Adjust invoice total</h2><p>This adds a charge or credit without rewriting issued invoice items.</p></div><button class="modal-close" type="button" aria-label="Close" (click)="adjustmentOpen = false">×</button></header><form (ngSubmit)="adjustInvoice()"><label>Adjustment type<select name="adjustmentDirection" required [(ngModel)]="adjustmentForm.direction"><option value="CHARGE">Additional charge</option><option value="CREDIT">Credit</option></select></label><label>Amount<input name="adjustmentAmount" type="number" min="0.01" step="0.01" required [(ngModel)]="adjustmentForm.amount" /></label><label>Reason<input name="adjustmentReason" maxlength="300" required [(ngModel)]="adjustmentForm.reason" /></label><footer><button class="secondary-button" type="button" (click)="adjustmentOpen = false">Cancel</button><button class="primary-button" type="submit" [disabled]="saving || !adjustmentForm.amount || !adjustmentForm.reason.trim()">{{ saving ? 'Saving…' : 'Save adjustment' }}</button></footer></form></section></div> }
    @if (paymentOpen && selectedInvoice) { <div class="modal-backdrop nested" (click)="paymentOpen = false" role="presentation"><section class="modal-card compact-modal" role="dialog" aria-modal="true" aria-labelledby="payment-title" (click)="$event.stopPropagation()"><header class="modal-heading"><div><p class="eyebrow">SCHOOL-SIDE LEDGER ENTRY</p><h2 id="payment-title">Record received payment</h2><p>This entry confirms a payment already verified by the school.</p></div><button class="modal-close" type="button" aria-label="Close" (click)="paymentOpen = false">×</button></header><form (ngSubmit)="recordPayment()"><label>Amount<input name="paymentAmount" type="number" min="0.01" [max]="selectedInvoice.balance" step="0.01" required [(ngModel)]="paymentForm.amount" /></label><label>Received by<select name="paymentMethod" required [(ngModel)]="paymentForm.method"><option value="CASH">Cash</option><option value="CHEQUE">Cheque</option><option value="BANK_TRANSFER">Bank transfer</option><option value="UPI_MANUAL">UPI verified manually</option><option value="OTHER">Other</option></select></label><label>Bank / payment reference <span>Optional</span><input name="paymentReference" maxlength="120" [(ngModel)]="paymentForm.referenceNumber" /></label><label>Note <span>Optional</span><textarea name="paymentNote" maxlength="300" rows="2" [(ngModel)]="paymentForm.note"></textarea></label><footer><button class="secondary-button" type="button" (click)="paymentOpen = false">Cancel</button><button class="primary-button" type="submit" [disabled]="saving || !paymentForm.amount">{{ saving ? 'Recording…' : 'Record and create receipt' }}</button></footer></form></section></div> }

    @if (refundPayment) { <div class="modal-backdrop nested" (click)="refundPayment = null" role="presentation"><section class="modal-card compact-modal" role="dialog" aria-modal="true" aria-labelledby="refund-title" (click)="$event.stopPropagation()"><header class="modal-heading"><div><p class="eyebrow">SCHOOL-SIDE LEDGER ENTRY</p><h2 id="refund-title">Request a refund</h2><p>Submit this after the refund has been issued. A different school member must approve it before the ledger changes.</p></div><button class="modal-close" type="button" aria-label="Close" (click)="refundPayment = null">×</button></header><form (ngSubmit)="recordRefund()"><label>Amount<input name="refundAmount" type="number" min="0.01" [max]="refundPayment.amount - refundPayment.refundedAmount" step="0.01" required [(ngModel)]="refundForm.amount" /></label><label>Reason<input name="refundReason" maxlength="300" required [(ngModel)]="refundForm.reason" /></label><label>Refund reference <span>Optional</span><input name="refundReference" maxlength="120" [(ngModel)]="refundForm.referenceNumber" /></label><footer><button class="secondary-button" type="button" (click)="refundPayment = null">Cancel</button><button class="primary-button" type="submit" [disabled]="saving || !refundForm.amount || !refundForm.reason.trim()">{{ saving ? 'Submitting…' : 'Submit refund request' }}</button></footer></form></section></div> }

    @if (receipt) { <div class="modal-backdrop receipt-backdrop" (click)="receipt = null" role="presentation"><section class="modal-card receipt-card print-receipt" role="dialog" aria-modal="true" aria-labelledby="receipt-title" (click)="$event.stopPropagation()"><header class="modal-heading"><div><p class="eyebrow">SCHOOL PAYMENT RECEIPT</p><h2 id="receipt-title">{{ schoolName }}</h2><p>{{ receipt.receiptNumber }}</p></div><button class="modal-close no-print" type="button" aria-label="Close" (click)="receipt = null">×</button></header><div class="receipt-details"><div><span>Student</span><b>{{ receipt.invoice.student.firstName }} {{ receipt.invoice.student.lastName }}</b><small>{{ receipt.invoice.student.admissionNumber }}</small></div><div><span>Invoice</span><b>{{ receipt.invoice.invoiceNumber }}</b></div><div><span>Academic year</span><b>{{ receipt.invoice.academicYear.name }}</b></div><div><span>Payment date</span><b>{{ receipt.receivedAt | date:'mediumDate' }}</b></div><div><span>Method</span><b>{{ prettyStatus(receipt.method) }}</b></div>@if (receipt.referenceNumber) { <div><span>Reference</span><b>{{ receipt.referenceNumber }}</b></div> }</div><div class="receipt-amount"><span>Amount received</span><strong>{{ receipt.amount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div>@if (receipt.refundedAmount > 0) { <p class="refund-line">Refunds recorded: {{ receipt.refundedAmount | currency:'INR':'symbol':'1.0-0':'en-IN' }}</p> }<footer class="no-print"><button class="secondary-button" type="button" (click)="receipt = null">Close</button><button class="primary-button" type="button" (click)="windowPrint()">Print receipt</button></footer></section></div> }
  `,
})
export class FeesPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly Math = Math;
  schoolName = 'School workspace';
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
      const dashboard = await firstValueFrom(this.http.get<{ school: { name: string }; userId: string; permissions: string[] }>('/api/v1/school/dashboard'));
      this.schoolName = dashboard.school.name;
      this.currentUserId = dashboard.userId;
      this.permissions = dashboard.permissions;
      await this.loadOverview();
      if (this.selectedYearId) await this.loadInvoices();
      if (this.canApproveRefunds) await this.loadRefundRequests();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Fee management information could not be loaded.');
    } finally { this.loading = false; }
  }

  async loadOverview(): Promise<void> {
    const params = this.selectedYearId ? new HttpParams().set('academicYearId', this.selectedYearId) : new HttpParams();
    this.overview = await firstValueFrom(this.http.get<FeeOverview>('/api/v1/school/fees', { params }));
    if (!this.selectedYearId && this.overview.academicYearId) this.selectedYearId = this.overview.academicYearId;
    if (!this.structureForm.academicYearId) this.structureForm.academicYearId = this.selectedYearId;
  }

  async refresh(): Promise<void> {
    try {
      await this.loadOverview();
      await this.loadInvoices();
      if (this.tab === 'pending') await this.loadPending();
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Fee information could not be refreshed.'); }
  }

  async onYearChanged(): Promise<void> {
    this.page = 1;
    this.structureForm.academicYearId = this.selectedYearId;
    this.selectedSectionId = '';
    try { await this.loadOverview(); await this.loadInvoices(); if (this.tab === 'pending') await this.loadPending(); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'The selected academic year could not be loaded.'); }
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
      this.refundRequests = await firstValueFrom(this.http.get<FeeRefundRequest[]>('/api/v1/school/fees/refund-requests'));
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Refund requests could not be loaded.'); }
  }

  async reviewRefund(refundRequest: FeeRefundRequest, decision: 'approve' | 'reject'): Promise<void> {
    const reason = this.refundReviewNotes[refundRequest.id]?.trim();
    if (!reason) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/fees/refund-requests/${refundRequest.id}/${decision}`, { reason }));
      await this.loadRefundRequests();
      if (this.selectedInvoice) await this.reloadSelectedInvoice();
      await this.refreshSummary();
      this.success = decision === 'approve' ? 'Refund approved and recorded in the fee ledger.' : 'Refund request rejected.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The refund request could not be reviewed.'); }
    finally { this.saving = false; }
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
    try { this.invoiceResult = await firstValueFrom(this.http.get<FeePageResult>('/api/v1/school/fees/invoices', { params })); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'Fee invoices could not be loaded.'); }
    finally { this.invoiceLoading = false; }
  }

  async loadPending(): Promise<void> {
    if (!this.selectedYearId) { this.pendingResult = null; return; }
    this.pendingLoading = true;
    let params = new HttpParams().set('academicYearId', this.selectedYearId).set('page', 1).set('pageSize', 100);
    if (this.selectedSectionId) params = params.set('sectionId', this.selectedSectionId);
    try { this.pendingResult = await firstValueFrom(this.http.get<FeePageResult>('/api/v1/school/fees/reports/pending', { params })); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'The pending-fee report could not be loaded.'); }
    finally { this.pendingLoading = false; }
  }

  async changePage(delta: number): Promise<void> { this.page = Math.max(1, this.page + delta); await this.loadInvoices(); }

  async createCategory(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/fees/categories', this.categoryForm));
      this.categoryForm = { code: '', name: '', description: '' };
      await this.loadOverview();
      this.success = 'Fee category added.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Fee category could not be added.'); }
    finally { this.saving = false; }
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
      await firstValueFrom(this.http.post('/api/v1/school/fees/structures', payload));
      this.selectedYearId = payload.academicYearId;
      this.structureForm = { academicYearId: payload.academicYearId, categoryId: '', sectionId: '', name: '', totalAmount: 0, installments: [{ label: 'Annual', amount: 0, dueDate: '' }] };
      await this.loadOverview();
      this.success = 'Fee structure saved with its installment schedule.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Fee structure could not be saved. Check that installment amounts equal the total.'); }
    finally { this.saving = false; }
  }

  async deactivateStructure(structure: FeeStructure): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/fees/structures/${structure.id}/deactivate`, {}));
      await this.loadOverview();
      this.success = `${structure.name} was deactivated. Already-issued invoices remain unchanged.`;
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The fee structure could not be deactivated.'); }
    finally { this.saving = false; }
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
      const result = await firstValueFrom(this.http.post<{ invoicesCreated: number; alreadyInvoiced: number }>('/api/v1/school/fees/invoices/generate', {
        academicYearId: this.selectedYearId,
        sectionId: this.selectedSectionId,
        installmentNumber: this.generateInstallmentNumber,
      }));
      this.generateOpen = false;
      this.success = `${result.invoicesCreated} invoice(s) issued; ${result.alreadyInvoiced} existing invoice(s) skipped.`;
      await this.loadOverview();
      await this.loadInvoices();
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Invoices could not be generated.'); }
    finally { this.saving = false; }
  }

  async openInvoice(invoice: FeeInvoice): Promise<void> {
    this.selectedInvoice = { ...invoice, payments: [], adjustments: [] };
    this.invoiceDetailLoading = true;
    try { this.selectedInvoice = await firstValueFrom(this.http.get<FeeInvoiceDetail>(`/api/v1/school/fees/invoices/${invoice.id}`)); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'Invoice details could not be loaded.'); this.selectedInvoice = null; }
    finally { this.invoiceDetailLoading = false; }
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
      await firstValueFrom(this.http.post(`/api/v1/school/fees/invoices/${this.selectedInvoice.id}/payments`, this.paymentForm, { headers: { 'Idempotency-Key': crypto.randomUUID() } }));
      this.paymentOpen = false;
      await this.reloadSelectedInvoice();
      await this.refreshSummary();
      this.success = 'Payment recorded and receipt number created.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The payment could not be recorded.'); }
    finally { this.saving = false; }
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
      await firstValueFrom(this.http.post(`/api/v1/school/fees/invoices/${this.selectedInvoice.id}/adjustments`, this.adjustmentForm, {
        headers: { 'Idempotency-Key': crypto.randomUUID() },
      }));
      this.adjustmentOpen = false;
      await this.reloadSelectedInvoice();
      await this.refreshSummary();
      this.success = 'Invoice adjustment saved to the audit ledger.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The invoice adjustment could not be saved.'); }
    finally { this.saving = false; }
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
      await firstValueFrom(this.http.post(`/api/v1/school/fees/payments/${this.refundPayment.id}/refund-requests`, this.refundForm, { headers: { 'Idempotency-Key': crypto.randomUUID() } }));
      this.refundPayment = null;
      if (this.canApproveRefunds) await this.loadRefundRequests();
      this.success = 'Refund request submitted. Another school member must approve it before the fee ledger changes.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The refund request could not be submitted.'); }
    finally { this.saving = false; }
  }

  async printReceipt(paymentId: string): Promise<void> {
    try {
      this.receipt = await firstValueFrom(this.http.get<FeeReceipt>(`/api/v1/school/fees/payments/${paymentId}/receipt`));
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Receipt details could not be loaded.'); }
  }

  windowPrint(): void { window.print(); }

  prettyStatus(value: string): string { return value.toLowerCase().replaceAll('_', ' ').replace(/w/g, (letter) => letter.toUpperCase()); }

  async logout(): Promise<void> { await this.sessions.logout(); await this.router.navigateByUrl('/login'); }

  private async reloadSelectedInvoice(): Promise<void> {
    if (!this.selectedInvoice) return;
    this.selectedInvoice = await firstValueFrom(this.http.get<FeeInvoiceDetail>(`/api/v1/school/fees/invoices/${this.selectedInvoice.id}`));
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

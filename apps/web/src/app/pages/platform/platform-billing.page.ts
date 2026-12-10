import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

interface PricingPlan {
  code: string;
  name: string;
  monthlyPrice: number;
  halfYearlyPrice: number;
  annualPrice: number;
  minimumStudentCount: number;
  studentLimit: number;
  isActive: boolean;
}
interface BillingSchool {
  id: string;
  name: string;
  status: string;
  createdAt: string;
  domains: { hostname: string }[];
  subscription: null | { status: string; billingInterval: string; quotedPrice: number | null; startsAt: string; nextRenewalAt: string | null; plan: { code: string; name: string } };
}
interface BillingOverview {
  currency: string;
  pricingStatus: string;
  policy: {
    schoolPricesExcludeTax: boolean;
    parentAnnualFee: number;
    teacherAnnualFee: number;
    schoolOnboardingFee: number;
    suggestedPilotWaivers: number;
    standardWebsiteIncluded: boolean;
    customDomainPricing: string;
    messagingPricing: string;
    premiumWebsitePricing: string;
    extraStorageAndIntegrations: string;
    paymentConvenienceFee: { minimum: number; percentage: number | null; maximum: number | null; status: string; illustrativePercentage: number };
    paymentCollectionStatus: string;
    parentCollectionMethod: string;
  };
  plans: PricingPlan[];
  schools: BillingSchool[];
  metrics: { activeSchoolSubscriptions: number; annualizedContractValue: number; pendingQuotes: number; pendingQuoteValue: number; collectedRevenue: number | null; collectionTracking: string };
  scenarios: { label: string; schools: number; parentsPerSchool: number; schoolSubscriptions: number; parentSubscriptions: number; totalAnnualGross: number }[];
}

@Component({
  selector: 'app-platform-billing-page',
  imports: [CurrencyPipe, DecimalPipe, FormsModule, RouterLink],
  styleUrl: './platform-billing.page.scss',
  template: `
    <main class="billing-shell">
      <header class="page-header"><div><a routerLink="/platform/dashboard" class="back-link">← Platform dashboard</a><h1>Plans &amp; revenue</h1><p class="intro">Manage the proposed school plans and review illustrative subscription revenue.</p></div><i class="bi bi-wallet2 hero-icon" aria-hidden="true"></i></header>
      @if (error) { <div class="error-banner" role="alert">{{ error }}<button type="button" aria-label="Dismiss" (click)="error = ''">×</button></div> }
      @if (loading) { <p class="loading">Loading pricing catalog…</p> }
      @if (overview) {
        <div class="notice"><b>Draft for pilot validation.</b><span>Rates are proposed, school prices exclude applicable taxes, and no checkout, invoice, or payment collection is enabled.</span></div>

        <section class="metric-grid" aria-label="Subscription metrics"><article><i class="bi bi-buildings" aria-hidden="true"></i><span>Active school subscriptions</span><b>{{ overview.metrics.activeSchoolSubscriptions }}</b><small>Contracted plans, excluding pending quotes</small></article><article><i class="bi bi-graph-up-arrow" aria-hidden="true"></i><span>Annualized school contract value</span><b>{{ overview.metrics.annualizedContractValue | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b><small>Based on active subscription terms</small></article><article><i class="bi bi-file-earmark-text" aria-hidden="true"></i><span>Pending plan quotes</span><b>{{ overview.metrics.pendingQuotes }}</b><small>{{ overview.metrics.pendingQuoteValue | currency:'INR':'symbol':'1.0-0':'en-IN' }} quoted; not collected</small></article><article><i class="bi bi-receipt" aria-hidden="true"></i><span>Subscription receipts</span><b>{{ overview.metrics.collectedRevenue | currency:'INR':'symbol':'1.0-2':'en-IN' }}</b><small>{{ overview.metrics.collectionTracking }}</small></article></section>

        <section class="section-block"><div class="section-title"><div><p class="eyebrow">SCHOOL SUBSCRIPTIONS</p><h2>School plans</h2><p>Active student limit is the plan capacity. Annual figures match the supplied model.</p></div><span class="draft-badge">Proposed · excludes GST</span></div><div class="plan-grid">@for (plan of overview.plans; track plan.code) { <article class="plan-card" [class.featured]="plan.code === 'STANDARD'"><div class="plan-top"><div><span class="plan-code">{{ plan.code }}</span><h3>{{ plan.name }}</h3></div><span class="student-limit">Up to {{ plan.studentLimit | number }} students</span></div><div class="price-row"><span>Monthly</span><b>{{ plan.monthlyPrice | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b></div><div class="price-row"><span>Half-yearly</span><b>{{ plan.halfYearlyPrice | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b></div><div class="price-row annual"><span>Yearly</span><b>{{ plan.annualPrice | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b></div><small class="tax-note">Prices exclude GST, if applicable.</small></article> }</div></section>

        <section class="section-card school-list"><div class="section-title"><div><p class="eyebrow">SCHOOL BILLING SETUP</p><h2>Recent schools &amp; plan quotes</h2><a routerLink="/platform/schools">Browse all schools</a><p>Creating a quote records a proposed plan only. It does not issue an invoice or charge the school.</p></div><button class="button secondary" type="button" (click)="load()">Refresh</button></div><div class="table-wrap"><table><thead><tr><th>SCHOOL</th><th>STATUS</th><th>PLAN</th><th>TERM</th><th>QUOTE / PRICE</th><th></th></tr></thead><tbody>@if (!overview.schools.length) { <tr><td colspan="6" class="empty">No schools registered yet.</td></tr> } @for (school of overview.schools; track school.id) { <tr><td><a [routerLink]="['/platform/schools',school.id]">{{ school.name }}</a><small>{{ school.domains[0]?.hostname || 'Domain pending' }}</small></td><td><span class="status-chip" [class.active]="school.status === 'ACTIVE'">{{ school.status }}</span></td><td>{{ school.subscription?.plan?.name || 'Not assigned' }}<small>{{ school.subscription?.status || 'No quote' }}</small></td><td>{{ school.subscription ? intervalLabel(school.subscription.billingInterval) : '—' }}</td><td>{{ school.subscription?.quotedPrice !== null && school.subscription?.quotedPrice !== undefined ? (school.subscription.quotedPrice | currency:'INR':'symbol':'1.0-0':'en-IN') : '—' }}</td><td><button class="button tiny" type="button" [disabled]="school.status !== 'ACTIVE' || (school.subscription && school.subscription.status !== 'PENDING_PAYMENT')" (click)="openQuote(school)">{{ school.subscription?.status === 'PENDING_PAYMENT' ? 'Edit quote' : school.subscription ? 'Assigned' : 'Create quote' }}</button></td></tr> }</tbody></table></div></section>

        <section class="commercial-grid"><article class="section-card"><p class="eyebrow">ADDITIONAL PRICING</p><h2>Other proposed charges</h2><div class="commercial-row"><span>Parent subscription</span><b>{{ overview.policy.parentAnnualFee | currency:'INR':'symbol':'1.0-0':'en-IN' }} / year</b><small>Separate from the school plan; collection method not decided.</small></div><div class="commercial-row"><span>Teacher subscription</span><b>{{ overview.policy.teacherAnnualFee === 0 ? 'Free' : (overview.policy.teacherAnnualFee | currency:'INR':'symbol':'1.0-0':'en-IN') }}</b><small>No per-teacher software fee.</small></div><div class="commercial-row"><span>School setup / onboarding</span><b>{{ overview.policy.schoolOnboardingFee | currency:'INR':'symbol':'1.0-0':'en-IN' }} one-time</b><small>Proposed; consider waiving for the first {{ overview.policy.suggestedPilotWaivers }} pilot schools.</small></div><div class="commercial-row"><span>Standard school website</span><b>{{ overview.policy.standardWebsiteIncluded ? 'Included' : 'Optional' }}</b><small>Custom domain at actual cost; messaging usage-based; premium design quoted by scope.</small></div><div class="commercial-row"><span>Extra storage &amp; integrations</span><b>Optional add-ons</b><small>Limits and prices need to be confirmed with pilot schools.</small></div></article>
          <article class="section-card fee-card"><p class="eyebrow">ONLINE FEE PAYMENTS</p><h2>Convenience fee is not active</h2><div class="fee-amount">From {{ overview.policy.paymentConvenienceFee.minimum | currency:'INR':'symbol':'1.0-0':'en-IN' }}</div><p>The percentage and maximum cap are not finalized. The PDF’s 1% calculation is illustrative only.</p><div class="approval-note"><b>Provider and compliance approval required</b><span>Do not add a checkout fee until its rate, cap, tax/refund treatment, UPI rules, and provider settlement terms are approved in writing.</span></div><small>Parent billing route: {{ overview.policy.parentCollectionMethod === 'NOT_DECIDED' ? 'not decided' : overview.policy.parentCollectionMethod }}</small></article></section>

        <section class="section-card calculator"><div class="section-title"><div><p class="eyebrow">ILLUSTRATIVE GROSS REVENUE</p><h2>Annual scenario calculator</h2><p>Subscription revenue only; excludes taxes, provider costs, operating expenses, refunds, and unpaid parents.</p></div></div><div class="calculator-inputs"><label>Basic schools<input type="number" min="0" step="1" name="basicSchools" [(ngModel)]="basicSchools" /></label><label>Standard schools<input type="number" min="0" step="1" name="standardSchools" [(ngModel)]="standardSchools" /></label><label>Premium schools<input type="number" min="0" step="1" name="premiumSchools" [(ngModel)]="premiumSchools" /></label><label>Paying parent accounts<input type="number" min="0" step="1" name="parentAccounts" [(ngModel)]="parentAccounts" /></label></div><div class="calculation"><div><span>Annual school subscriptions</span><b>{{ estimatedSchoolRevenue | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b></div><div><span>Annual parent subscriptions</span><b>{{ estimatedParentRevenue | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b></div><div class="total"><span>Illustrative annual gross</span><b>{{ estimatedTotal | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b></div></div><div class="examples"><b>Examples from the pricing model</b>@for (scenario of overview.scenarios; track scenario.label) { <div><span>{{ scenario.label }}</span><strong>{{ scenario.schoolSubscriptions | currency:'INR':'symbol':'1.0-0':'en-IN' }} school + {{ scenario.parentSubscriptions | currency:'INR':'symbol':'1.0-0':'en-IN' }} parent = {{ scenario.totalAnnualGross | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div> }</div></section>


      }
    </main>

    @if (quoteSchool) { <div class="backdrop" (click)="quoteSchool = null" role="presentation"><section class="quote-dialog" role="dialog" aria-modal="true" aria-labelledby="quote-title" (click)="$event.stopPropagation()"><header><div><p class="eyebrow">NON-BINDING PRICE QUOTE</p><h2 id="quote-title">{{ quoteSchool.name }}</h2><p>Select a proposed school plan and billing term.</p></div><button type="button" class="close" aria-label="Close" (click)="quoteSchool = null">×</button></header><form (ngSubmit)="createQuote()"><label>Plan<select name="quotePlan" required [(ngModel)]="quotePlanCode"><option value="">Choose a plan</option>@for (plan of overview?.plans ?? []; track plan.code) { <option [value]="plan.code">{{ plan.name }} · up to {{ plan.studentLimit }} students</option> }</select></label><label>Billing interval<select name="quoteInterval" required [(ngModel)]="quoteInterval"><option value="MONTHLY">Monthly</option><option value="HALF_YEARLY">Half-yearly</option><option value="ANNUAL">Yearly</option></select></label>@if (selectedPlan; as plan) { <div class="quote-amount"><span>Proposed price</span><b>{{ quotePrice(plan) | currency:'INR':'symbol':'1.0-0':'en-IN' }}</b><small>Excludes applicable taxes. No payment will be collected.</small></div> }<footer><button type="button" class="button secondary" (click)="quoteSchool = null">Cancel</button><button type="submit" class="button primary" [disabled]="quoteSaving || !quotePlanCode">{{ quoteSaving ? 'Saving…' : 'Save pending quote' }}</button></footer></form></section></div> }
  `,

})
export class PlatformBillingPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  private readonly http = inject(HttpClient);
  overview: BillingOverview | null = null;
  loading = true;
  quoteSaving = false;
  error = '';
  quoteSchool: BillingSchool | null = null;
  quotePlanCode = '';
  quoteInterval: 'MONTHLY' | 'HALF_YEARLY' | 'ANNUAL' = 'ANNUAL';
  basicSchools = 0;
  standardSchools = 3;
  premiumSchools = 0;
  parentAccounts = 900;

  get selectedPlan(): PricingPlan | null { return this.overview?.plans.find(({ code }) => code === this.quotePlanCode) ?? null; }
  get estimatedSchoolRevenue(): number {
    const plans = this.overview?.plans ?? [];
    return this.basicSchools * (plans.find(({ code }) => code === 'BASIC')?.annualPrice ?? 0)
      + this.standardSchools * (plans.find(({ code }) => code === 'STANDARD')?.annualPrice ?? 0)
      + this.premiumSchools * (plans.find(({ code }) => code === 'PREMIUM')?.annualPrice ?? 0);
  }
  get estimatedParentRevenue(): number { return this.parentAccounts * (this.overview?.policy.parentAnnualFee ?? 20); }
  get estimatedTotal(): number { return this.estimatedSchoolRevenue + this.estimatedParentRevenue; }

  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try { this.overview = await firstValueFrom(this.http.get<BillingOverview>('/api/v1/platform/billing')); }
    catch { this.error = 'Pricing and billing information could not be loaded.'; }
    finally { this.loading = false; this.changes.markForCheck(); }
  }

  openQuote(school: BillingSchool): void {
    this.error = '';
    this.quoteSchool = school;
    this.quotePlanCode = school.subscription?.plan.code ?? 'BASIC';
    const interval = school.subscription?.billingInterval;
    this.quoteInterval = interval === 'MONTHLY' || interval === 'HALF_YEARLY' || interval === 'ANNUAL'
      ? interval
      : 'ANNUAL';
  }

  quotePrice(plan: PricingPlan): number {
    if (this.quoteInterval === 'MONTHLY') return plan.monthlyPrice;
    if (this.quoteInterval === 'HALF_YEARLY') return plan.halfYearlyPrice;
    return plan.annualPrice;
  }

  intervalLabel(interval: string): string {
    if (interval === 'HALF_YEARLY') return 'Half-yearly';
    return interval === 'MONTHLY' ? 'Monthly' : 'Yearly';
  }

  async createQuote(): Promise<void> {
    if (!this.quoteSchool) return;
    this.quoteSaving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/platform/billing/schools/${this.quoteSchool.id}/quote`, {
        planCode: this.quotePlanCode,
        billingInterval: this.quoteInterval,
      }));
      this.quoteSchool = null;
      await this.load();
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The school pricing quote could not be saved.'); }
    finally { this.quoteSaving = false; this.changes.markForCheck(); }
  }


  private apiMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const response = error.error;
      if (typeof response === 'object' && response !== null && 'message' in response && typeof response.message === 'string') return response.message;
    }
    return fallback;
  }
}

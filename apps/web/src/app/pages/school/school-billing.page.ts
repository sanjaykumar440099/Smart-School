import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

interface SchoolInvoice {
  invoiceNumber: string;
  amount: number;
  currency: string;
  status: string;
  issuedAt: string;
  dueAt: string | null;
  paidAt: string | null;
}

interface SchoolBillingData {
  subscription: null | {
    status: string;
    billingInterval: string;
    quotedPrice: number | null;
    startsAt: string;
    trialEndsAt: string | null;
    nextRenewalAt: string | null;
    endsAt: string | null;
    plan: {
      code: string;
      name: string;
      studentLimit: number;
      monthlyPrice: number;
      halfYearlyPrice: number;
      annualPrice: number;
    };
    invoices: SchoolInvoice[];
  };
  pricingPolicy: {
    currency: string;
    pricingStatus: string;
    schoolPricesExcludeTax: boolean;
    parentAnnualFee: number;
    teacherAnnualFee: number;
    standardWebsiteIncluded: boolean;
    paymentCollectionStatus: string;
  };
  paymentAvailable: boolean;
}

@Component({
  selector: 'app-school-billing-page',
  imports: [CurrencyPipe, DatePipe, RouterLink],
  template: `
    <main class="school-billing-shell">
      <header class="billing-header">
        <div>
          <a routerLink="/school/dashboard">← School dashboard</a>
          <p class="eyebrow">SCHOOL SUBSCRIPTION</p>
          <h1>Subscription &amp; pricing</h1>
          <p class="subtitle">Review your school's proposed plan and billing terms.</p>
        </div>
        <button type="button" class="secondary-button" (click)="logout()">Sign out</button>
      </header>

      @if (loading) { <p class="message">Loading subscription details…</p> }
      @if (error) { <div class="error-message" role="alert">{{ error }}</div> }

      @if (billing) {
        <div class="notice"><strong>Payments are not enabled.</strong> This page shows plan information only. No invoice or payment can be created here.</div>

        @if (billing.subscription; as subscription) {
          <section class="plan-card">
            <div class="plan-heading">
              <div><p class="eyebrow">CURRENT SCHOOL PLAN</p><h2>{{ subscription.plan.name }}</h2></div>
              <span class="status-badge">{{ subscription.status }}</span>
            </div>
            <div class="plan-details">
              <div><span>Billing term</span><strong>{{ intervalLabel(subscription.billingInterval) }}</strong></div>
              <div><span>Quoted term price</span><strong>{{ subscription.quotedPrice === null ? 'Not quoted' : (subscription.quotedPrice | currency:'INR':'symbol':'1.0-0':'en-IN') }}</strong></div>
              <div><span>Student capacity</span><strong>Up to {{ subscription.plan.studentLimit }} students</strong></div>
              <div><span>Plan start date</span><strong>{{ subscription.startsAt | date:'mediumDate' }}</strong></div>
              <div><span>Next renewal</span><strong>{{ subscription.nextRenewalAt ? (subscription.nextRenewalAt | date:'mediumDate') : 'Not scheduled' }}</strong></div>
              @if (subscription.trialEndsAt) { <div><span>Trial ends</span><strong>{{ subscription.trialEndsAt | date:'mediumDate' }}</strong></div> }
            </div>
            <p class="tax-note">School plan prices exclude applicable taxes.</p>
          </section>

          <section class="price-card">
            <p class="eyebrow">PROPOSED PLAN PRICE LIST</p>
            <h2>{{ subscription.plan.name }} rates</h2>
            <div class="price-row"><span>Monthly</span><strong>{{ subscription.plan.monthlyPrice | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div>
            <div class="price-row"><span>Half-yearly</span><strong>{{ subscription.plan.halfYearlyPrice | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div>
            <div class="price-row"><span>Yearly</span><strong>{{ subscription.plan.annualPrice | currency:'INR':'symbol':'1.0-0':'en-IN' }}</strong></div>
          </section>

          <section class="invoice-card">
            <p class="eyebrow">BILLING HISTORY</p>
            <h2>Invoices</h2>
            @if (subscription.invoices.length) {
              <div class="table-wrap"><table><thead><tr><th>INVOICE</th><th>ISSUED</th><th>DUE</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>
                @for (invoice of subscription.invoices; track invoice.invoiceNumber) {
                  <tr><td>{{ invoice.invoiceNumber }}</td><td>{{ invoice.issuedAt | date:'mediumDate' }}</td><td>{{ invoice.dueAt ? (invoice.dueAt | date:'mediumDate') : '—' }}</td><td>{{ invoice.amount | currency:invoice.currency:'symbol':'1.0-0':'en-IN' }}</td><td>{{ invoice.status }}</td></tr>
                }
              </tbody></table></div>
            } @else {
              <p class="empty-state">No invoices have been issued for this subscription.</p>
            }
          </section>
        } @else {
          <section class="empty-plan"><p class="eyebrow">NO PLAN ASSIGNED</p><h2>Your subscription quote is not ready yet.</h2><p>Contact your Smart School platform administrator to review the proposed plans and prepare a quote.</p></section>
        }

        <section class="policy-card"><h2>Other pricing terms</h2><div><span>Parent subscription</span><strong>{{ billing.pricingPolicy.parentAnnualFee | currency:'INR':'symbol':'1.0-0':'en-IN' }} per year</strong><small>Separate parent subscription; how it will be collected is still being decided.</small></div><div><span>Teacher subscription</span><strong>{{ billing.pricingPolicy.teacherAnnualFee === 0 ? 'Free' : (billing.pricingPolicy.teacherAnnualFee | currency:'INR':'symbol':'1.0-0':'en-IN') }}</strong></div><div><span>Standard school website</span><strong>{{ billing.pricingPolicy.standardWebsiteIncluded ? 'Included' : 'Not included' }}</strong></div><p>All displayed prices are proposed and may change after pilot validation.</p></section>
      }
    </main>
  `,
  styles: [`
    .school-billing-shell{min-height:100vh;padding:clamp(18px,4vw,48px);background:#f5f7fa;color:#1d2939}.billing-header{max-width:950px;margin:0 auto 18px;display:flex;align-items:flex-end;justify-content:space-between;gap:14px}.billing-header a{display:inline-block;margin-bottom:13px;color:#546b91;text-decoration:none;font-size:11px}.eyebrow{margin:0 0 6px;color:#5475b8;font-size:9px;font-weight:800;letter-spacing:.12em}.billing-header h1{margin:0;font-size:25px}.subtitle{margin:6px 0 0;color:#7b8795;font-size:10px}.secondary-button{min-height:33px;padding:0 11px;border:1px solid #d9e1eb;border-radius:6px;background:#fff;color:#40556d;font:inherit;font-size:9px;font-weight:700;cursor:pointer}.notice,.plan-card,.price-card,.invoice-card,.empty-plan,.policy-card{max-width:950px;margin:0 auto 12px;padding:14px;border:1px solid #e4e9ef;border-radius:9px;background:#fff;box-shadow:0 6px 20px #1734500a}.notice{background:#fffaf0;border-color:#e8d9a9;color:#786028;font-size:9px}.notice strong{margin-right:5px}.plan-heading{display:flex;justify-content:space-between;align-items:center}.plan-heading h2,.price-card h2,.invoice-card h2,.empty-plan h2,.policy-card h2{margin:0;color:#283a50;font-size:15px}.status-badge{padding:5px 8px;border-radius:99px;background:#edf2fa;color:#47618c;font-size:8px;font-weight:700}.plan-details{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12px;margin-top:15px;padding:12px;background:#f7f9fc;border-radius:6px}.plan-details div{display:grid;gap:4px}.plan-details span,.policy-card span{color:#7c8997;font-size:8px}.plan-details strong,.policy-card strong{color:#344b6b;font-size:9px}.tax-note{margin:9px 0 0;color:#919daa;font-size:8px}.price-card{max-width:950px}.price-card h2,.invoice-card h2{margin-bottom:8px}.price-row{display:flex;justify-content:space-between;padding:8px 0;border-top:1px solid #edf0f3;color:#68778b;font-size:9px}.price-row strong{color:#344b6b}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;white-space:nowrap}th{padding:8px;background:#f7f9fb;color:#8a97a5;text-align:left;font-size:8px;letter-spacing:.06em}td{padding:9px 8px;border-top:1px solid #eef1f4;color:#596d80;font-size:9px}.empty-state,.message{color:#7b8795;font-size:10px}.empty-plan h2{margin:2px 0 7px}.empty-plan>p:last-child,.policy-card>p{color:#7b8795;font-size:9px;line-height:1.5}.policy-card>div{display:grid;grid-template-columns:1fr auto;gap:4px 10px;padding:8px 0;border-top:1px solid #edf0f3}.policy-card small{grid-column:1/-1;color:#919daa;font-size:8px}.error-message{max-width:950px;margin:0 auto 12px;padding:10px;border:1px solid #f0cdca;border-radius:6px;background:#fff6f5;color:#9a4a43;font-size:9px}
    @media(max-width:620px){.school-billing-shell{padding:15px}.billing-header{align-items:flex-start}.billing-header h1{font-size:22px}.plan-details{grid-template-columns:1fr 1fr}.plan-card,.price-card,.invoice-card,.empty-plan,.policy-card{padding:12px}}
  `],
})
export class SchoolBillingPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  billing: SchoolBillingData | null = null;
  loading = true;
  error = '';

  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    try {
      this.billing = await firstValueFrom(this.http.get<SchoolBillingData>('/api/v1/school/billing'));
    } catch {
      this.error = 'Subscription information could not be loaded for this school.';
    } finally {
      this.loading = false;
    }
  }

  intervalLabel(interval: string): string {
    if (interval === 'HALF_YEARLY') return 'Half-yearly';
    return interval === 'MONTHLY' ? 'Monthly' : 'Yearly';
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }
}

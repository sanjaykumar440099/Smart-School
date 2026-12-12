import { PlatformBillingApiService } from '../services/platform-billing-api.service';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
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
  templateUrl: './platform-billing.page.html',

})
export class PlatformBillingPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  private readonly api = inject(PlatformBillingApiService);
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
    try { this.overview = await firstValueFrom(this.api.get<BillingOverview>('/billing')); }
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
      await firstValueFrom(this.api.post(`/billing/schools/${this.quoteSchool.id}/quote`, {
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

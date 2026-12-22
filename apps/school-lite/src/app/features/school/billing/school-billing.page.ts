import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { SchoolBillingService } from '../services/school-billing.service';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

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
  imports: [TranslatePipe, CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './school-billing.page.html',
  styleUrl: './school-billing.page.scss',
})
export class SchoolBillingPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly api = inject(SchoolBillingService);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  billing: SchoolBillingData | null = null;
  loading = true;
  error = '';

  ngOnInit(): void { void this.load(); }

  async load(): Promise<void> {
    try {
      this.billing = await firstValueFrom(this.api.get<SchoolBillingData>('/billing'));
    } catch {
      this.error = 'Subscription information could not be loaded for this school.';
    } finally {
      this.loading = false;
      this.changes.markForCheck();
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

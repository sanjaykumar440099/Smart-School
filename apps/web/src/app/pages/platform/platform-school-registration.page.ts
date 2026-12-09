import { CurrencyPipe, DecimalPipe, DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, OnDestroy, OnInit } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

type SchoolType = 'PRIMARY' | 'MIDDLE' | 'HIGH' | 'HIGHER_SECONDARY';
type BillingInterval = 'MONTHLY' | 'HALF_YEARLY' | 'ANNUAL';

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

interface BillingCatalog {
  currency: string;
  pricingStatus: string;
  plans: PricingPlan[];
}

interface RegistrationResult {
  schoolId: string;
  provisioningJobId: string;
  status: string;
  domainVerification?: { recordName: string; recordType: 'TXT'; recordValue: string };
}

const SIDEBAR_STORAGE_KEY = 'smart-school.platform-sidebar-collapsed';

@Component({
  selector: 'app-platform-school-registration-page',
  imports: [CurrencyPipe, DecimalPipe, FormsModule, RouterLink],
  templateUrl: './platform-school-registration.page.html',
  styleUrl: './platform-school-registration.page.scss',
})
export class PlatformSchoolRegistrationPage implements OnInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  private readonly document = inject(DOCUMENT);
  private objectUrl = '';
  sidebarCollapsed = false;
  step = 1;
  saving = false;
  plansLoading = true;
  planError = '';
  error = '';
  logoFile: File | null = null;
  logoPreview = '';
  selectedPlan = '';
  billingInterval: BillingInterval = 'ANNUAL';
  plans: PricingPlan[] = [];
  result: RegistrationResult | null = null;
  warnings: string[] = [];
  slugEdited = false;
  private registrationIdempotencyKey = '';

  readonly steps = [
    { number: 1, label: 'School Details' },
    { number: 2, label: 'Admin Details' },
    { number: 3, label: 'Plan & Subscription' },
    { number: 4, label: 'Review & Submit' },
  ];

  form = {
    name: '',
    schoolType: 'PRIMARY' as SchoolType,
    slug: '',
    hostname: '',
    address: '',
    state: '',
    district: '',
    pinCode: '',
    academicSession: '2026-27',
    adminFirstName: '',
    adminLastName: '',
    adminMobile: '',
    adminEmail: '',
    adminInitialPassword: '',
    confirmPassword: '',
  };

  ngOnInit(): void {
    try {
      this.sidebarCollapsed = this.document.defaultView?.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      this.sidebarCollapsed = false;
    }
    void this.loadPlans();
  }

  ngOnDestroy(): void {
    this.releasePreview();
  }

  toggleSidebar(): void {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    try {
      this.document.defaultView?.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(this.sidebarCollapsed));
    } catch {
      // Keep the current layout if browser storage is unavailable.
    }
  }

  suggestSlug(name: string): void {
    if (this.slugEdited) return;
    this.form.slug = name
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 63);
    this.form.hostname = this.form.slug ? `${this.form.slug}.smart-school.local` : '';
  }

  markSlugEdited(): void {
    this.slugEdited = true;
    if (this.form.slug) this.form.hostname = `${this.form.slug}.smart-school.local`;
  }

  next(form: NgForm): void {
    form.form.markAllAsTouched();
    if (form.invalid) return;
    if (this.step === 2 && this.form.adminInitialPassword !== this.form.confirmPassword) {
      this.error = 'The passwords do not match.';
      return;
    }
    this.error = '';
    this.step = Math.min(4, this.step + 1);
  }

  previous(): void {
    this.error = '';
    this.step = Math.max(1, this.step - 1);
  }

  goToStep(number: number): void {
    if (number < this.step) {
      this.error = '';
      this.step = number;
    }
  }

  selectedPlanDetails(): PricingPlan | undefined {
    return this.plans.find((plan) => plan.code === this.selectedPlan);
  }

  priceFor(plan: PricingPlan): number {
    if (this.billingInterval === 'MONTHLY') return plan.monthlyPrice;
    if (this.billingInterval === 'HALF_YEARLY') return plan.halfYearlyPrice;
    return plan.annualPrice;
  }

  onLogoSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    this.error = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type)) {
      this.error = 'Choose a PNG or JPG logo.';
      input.value = '';
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      this.error = 'The logo must be 2 MB or smaller.';
      input.value = '';
      return;
    }
    this.releasePreview();
    this.logoFile = file;
    this.objectUrl = URL.createObjectURL(file);
    this.logoPreview = this.objectUrl;
  }

  async loadPlans(): Promise<void> {
    this.plansLoading = true;
    this.planError = '';
    try {
      const catalog = await firstValueFrom(this.http.get<BillingCatalog>('/api/v1/platform/billing'));
      this.plans = catalog.plans.filter((plan) => plan.isActive);
      if (!this.selectedPlan && this.plans.some((plan) => plan.code === 'STANDARD')) this.selectedPlan = 'STANDARD';
      else if (!this.selectedPlan && this.plans[0]) this.selectedPlan = this.plans[0].code;
    } catch {
      this.planError = 'The plan catalog could not be loaded. You can continue without a quote and create one later from Plans & revenue.';
    } finally {
      this.plansLoading = false;
      this.changeDetector.markForCheck();
    }
  }

  async submit(): Promise<void> {
    if (this.saving || this.result) return;
    this.saving = true;
    this.error = '';
    this.warnings = [];
    try {
      const registration = await firstValueFrom(
        this.http.post<RegistrationResult>('/api/v1/platform/schools', {
          name: this.form.name.trim(),
          slug: this.form.slug.trim(),
          hostname: this.form.hostname.trim(),
          adminEmail: this.form.adminEmail.trim(),
          adminFirstName: this.form.adminFirstName.trim(),
          adminLastName: this.form.adminLastName.trim(),
          adminInitialPassword: this.form.adminInitialPassword,
          schoolType: this.form.schoolType,
          address: this.form.address.trim(),
          state: this.form.state.trim(),
          district: this.form.district.trim(),
          pinCode: this.form.pinCode.trim(),
          academicSession: this.form.academicSession,
          adminMobile: this.form.adminMobile.trim(),
        }, { headers: { 'Idempotency-Key': this.registrationIdempotencyKey ||= crypto.randomUUID() } }),
      );
      this.result = registration;
      this.registrationIdempotencyKey = '';
      this.form.adminInitialPassword = '';
      this.form.confirmPassword = '';

      if (this.selectedPlan) {
        try {
          await firstValueFrom(this.http.post(`/api/v1/platform/billing/schools/${registration.schoolId}/quote`, {
            planCode: this.selectedPlan,
            billingInterval: this.billingInterval,
          }));
        } catch {
          this.warnings.push('The school was registered, but the subscription quote could not be created. You can add it later from Plans & revenue.');
        }
      }

      if (this.logoFile) {
        try {
          const logo = new FormData();
          logo.append('file', this.logoFile);
          await firstValueFrom(this.http.post(`/api/v1/platform/schools/${registration.schoolId}/branding/logo`, logo));
        } catch {
          this.warnings.push('The school was registered, but its logo upload did not complete. You can upload it later in school branding settings.');
        }
      }
      this.changeDetector.markForCheck();
    } catch (error: unknown) {
      this.error = this.registrationError(error);
    } finally {
      this.saving = false;
      this.changeDetector.markForCheck();
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/platform/login');
  }

  private registrationError(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const message: unknown = error.error?.message;
      if (typeof message === 'string') return message;
      if (Array.isArray(message)) return message.filter((part): part is string => typeof part === 'string').join(' ');
      if (error.status === 0) return 'Could not reach the platform API. Check that the API server is running, then try again.';
      if (error.status === 409) return 'That school subdomain or domain is already in use. Update the school URL and try again.';
    }
    return 'School registration could not be completed. Review the school URL and administrator details, then try again.';
  }

  private releasePreview(): void {
    if (this.objectUrl) URL.revokeObjectURL(this.objectUrl);
    this.objectUrl = '';
    this.logoPreview = '';
  }
}

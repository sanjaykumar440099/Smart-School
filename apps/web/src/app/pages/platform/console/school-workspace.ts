import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom, Observable } from 'rxjs';
import { PlatformShell } from '../platform-shell';
import { consoleError } from './console-error';

const colors = { primaryColor: 'Primary', secondaryColor: 'Secondary', accentColor: 'Accent', backgroundColor: 'Background', headerColor: 'Header', sidebarColor: 'Sidebar' };
type Branding = Record<keyof typeof colors, string> & { browserTitle: string; themeMode: string; defaultLanguage: string; approvedFont: string; loginPageVariant: string };
interface Merchant { provider: string; stage: string; merchantRef: string | null }
interface Details {
  id: string; name: string; status: string; slug: string;
  domains: { id: string; hostname: string; isPrimary: boolean; verifiedAt: string | null }[];
  modules: { code: string; displayName: string; enabled: boolean; isAvailable: boolean }[];
  subscription: { status: string; updatedAt: string; endsAt: string | null; plan: { name: string; trialDays: number } } | null;
  merchantOnboarding: Merchant | null;
  provisioningJobs: { id: string; status: string; attemptCount: number; errorCode: string | null; queuedAt: string }[];
  plans: { code: string; name: string }[];
}
interface Challenge { hostname: string; recordName: string; recordValue: string }
interface Ledger {
  gross: number; refunded: number; total: number; pageSize: number;
  items: { id: string; receiptNumber: string; amount: string; refundedAmount: string; receivedAt: string; method: string }[];
  refunds: { id: string; refundNumber: string; amount: string; refundedAt: string }[];
}
const emptyStatement = () => ({ statementRef: '', statementDate: '', schoolAmount: '', platformFee: '' });
const newMerchant = (): Merchant => ({ provider: 'CASHFREE', stage: 'DRAFT', merchantRef: '' });
@Component({
  selector: 'app-school-workspace', imports: [PlatformShell, RouterLink, FormsModule, DatePipe, CurrencyPipe],
  templateUrl: './school-workspace.html', styleUrl: './console.scss',
})
export class SchoolWorkspace {
  private readonly http = inject(HttpClient);
  readonly info = signal<Details | null>(null);
  readonly busy = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly challenge = signal<Challenge | null>(null);
  readonly ledger = signal<Ledger | null>(null);
  readonly tabs = ['Overview', 'Branding', 'Domains', 'Modules', 'Subscription', 'Finance'] as const;
  readonly tab = signal<typeof this.tabs[number]>('Overview');
  readonly colors = Object.entries(colors) as [keyof typeof colors, string][];
  branding?: Branding;
  statement = emptyStatement();
  merchant = newMerchant();
  hostname = '';
  planCode = '';
  interval = 'ANNUAL';
  endDate = '';
  term: 'TRIAL' | 'ACTIVE' = 'TRIAL';
  confirmAccess = false;
  ledgerPage = 1;
  private id = '';
  private revision = 0;
  private ledgerRevision = 0;
  private get url() { return '/api/v1/platform/console/schools/' + this.id; }
  private get schoolUrl() { return '/api/v1/platform/schools/' + this.id; }

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(takeUntilDestroyed()).subscribe(params => {
      this.id = params.get('id') ?? '';
      this.statement = emptyStatement();
      this.tab.set('Overview');
      this.info.set(null);
      this.ledger.set(null);
      this.challenge.set(null);
      this.notice.set('');
      this.saving.set(false);
      this.confirmAccess = false;
      this.endDate = this.hostname = '';
      void this.load();
    });
  }

  async load() {
    const revision = ++this.revision;
    this.busy.set(true);
    this.error.set('');
    try {
      const [info, branding] = await Promise.all([
        firstValueFrom(this.http.get<Details>(this.url)),
        firstValueFrom(this.http.get<Branding>(this.schoolUrl + '/branding')),
      ]);
      if (revision !== this.revision) return;
      this.info.set(info);
      this.branding = branding;
      this.merchant = info.merchantOnboarding ? { ...info.merchantOnboarding } : newMerchant();
      this.planCode = info.plans.some(p => p.code === this.planCode) ? this.planCode : info.plans[0]?.code ?? '';
      if (!this.endDate && info.subscription?.status === 'PENDING_PAYMENT' && info.subscription.plan.trialDays > 0) {
        const end = new Date();
        end.setUTCDate(end.getUTCDate() + info.subscription.plan.trialDays - 1);
        this.endDate = end.toISOString().slice(0, 10);
      }
      this.term = info.subscription?.status === 'PENDING_PAYMENT' ? 'TRIAL' : 'ACTIVE';
    } catch (error) {
      if (revision === this.revision) this.error.set(consoleError(error));
    } finally { if (revision === this.revision) this.busy.set(false); }
  }

  open(tab: typeof this.tabs[number]) {
    this.tab.set(tab);
    this.confirmAccess = false;
    this.notice.set('');
    this.error.set('');
    if (tab === 'Finance' && this.info()?.status === 'ACTIVE') void this.loadLedger(1);
  }

  async save<T>(request: Observable<T>, message: string, done?: (value: T) => void) {
    if (this.saving()) return;
    const id = this.id;
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const value = await firstValueFrom(request);
      if (id !== this.id) return;
      done?.(value);
      this.notice.set(message);
      await this.load();
    } catch (error) {
      if (id === this.id) this.error.set(consoleError(error));
    } finally { if (id === this.id) this.saving.set(false); }
  }

  saveBranding() {
    const b = this.branding!;
    const dto = { browserTitle: b.browserTitle.trim(), themeMode: b.themeMode, defaultLanguage: b.defaultLanguage, approvedFont: b.approvedFont, loginPageVariant: b.loginPageVariant,
      ...Object.fromEntries(this.colors.map(([key]) => [key,b[key]])) };
    void this.save(this.http.patch(this.schoolUrl + '/branding', dto), 'School branding saved.');
  }

  upload(kind: 'logo' | 'favicon', field: HTMLInputElement) {
    const file = field.files?.[0];
    if (!file) return;
    const body = new FormData();
    body.append('file', file);
    void this.save(this.http.post(this.schoolUrl + '/branding/' + kind, body), 'Image saved.');
    field.value = '';
  }

  toggleAccess() {
    const status = this.info()?.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
    void this.save(this.http.patch(this.url + '/access', { status }), 'School access updated.', () => this.confirmAccess = false);
  }
  toggleModule(code: string, enabled: boolean) {
    void this.save(this.http.patch(this.schoolUrl + '/modules/' + code, { enabled }), 'Module access saved.');
  }
  addDomain() {
    void this.save(this.http.post(this.url + '/domains', { hostname: this.hostname.trim() }), 'Domain added. Issue a TXT challenge to prove ownership.', () => this.hostname = '');
  }
  issue(id: string) {
    this.challenge.set(null);
    void this.save(this.http.post<Challenge>(this.url + '/domains/' + id + '/challenge', {}), 'Publish this TXT record with the domain DNS provider.', value => this.challenge.set(value));
  }
  verify(id: string) {
    void this.save(this.http.post(this.schoolUrl + '/domains/' + id + '/verify', {}), 'Domain ownership verified.', () => this.challenge.set(null));
  }
  retry(id: string) {
    void this.save(this.http.post(this.url + '/jobs/' + id + '/retry', {}), 'Provisioning queued for retry.');
  }
  quote() {
    void this.save(this.http.post('/api/v1/platform/billing/schools/' + this.id + '/quote', {planCode: this.planCode, billingInterval: this.interval}), 'Subscription quote saved.');
  }
  activate() {
    void this.save(this.http.post(this.url + '/term', { status: this.term, endDate: this.endDate, version: this.info()?.subscription?.updatedAt }), 'Subscription term saved.', () => this.endDate = '');
  }
  recordStatement() {
    void this.save(this.http.post(this.url + '/settlements', this.statement), 'Statement recorded in the settlement register.', () => this.statement = emptyStatement());
  }
  saveMerchant() {
    void this.save(this.http.patch(this.url + '/merchant', this.merchant), 'Merchant onboarding record saved.');
  }
  async loadLedger(page: number) {
    const id = this.id;
    const version = ++this.ledgerRevision;
    this.ledgerPage = page;
    this.ledger.set(null);
    this.error.set('');
    try {
      const result = await firstValueFrom(this.http.get<Ledger>(this.url + '/payments', { params: { page } }));
      if (id === this.id && version === this.ledgerRevision) this.ledger.set(result);
    } catch (error) {
      if (id === this.id && version === this.ledgerRevision) this.error.set(consoleError(error));
    }
  }
}

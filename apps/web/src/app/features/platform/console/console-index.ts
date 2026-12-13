import { PlatformConsoleApiService } from '../services/platform-console-api.service';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { consoleError } from './console-error';

const sections = {
  settings: { title: 'Platform settings', intro: 'Manage subscription plans, pricing and trial defaults.', icon: 'sliders', filter: '' },
  schools: { title: 'Schools', intro: 'Manage school access, identity and services.', icon: 'buildings', filter: 'School name, slug or domain' },
  users: { title: 'Platform users', intro: 'Manage the administrators who operate Smart School.', icon: 'people', filter: 'Name or email address' },
  health: { title: 'System health', intro: 'Monitor database readiness and school provisioning.', icon: 'activity', filter: 'School name' },
  audit: { title: 'Audit history', intro: 'Review administrative actions across schools.', icon: 'clock-history', filter: 'Action, e.g. school.register' },
  finance: { title: 'Financial reports', intro: 'Review subscription receipts, school payments and settlement availability.', icon: 'wallet2', filter: '' },
};
type Area = keyof typeof sections;
interface Row {
  provider?: string; statementRef?: string; schoolAmount?: string; platformFee?: string; statementDate?: string; settledAt?: string; transferRef?: string;
  monthlyPrice?: string; halfYearlyPrice?: string; annualPrice?: string; minimumStudentCount?: number;
  code?: string; studentLimit?: number; trialDays?: number; updatedAt?: string;
  id: string; name?: string; slug?: string; domains?: { hostname: string }[]; status?: string; students?: number | null; databaseProvisioned?: boolean;
  modules?: { moduleCode: string }[];
  subscription?: { status: string; billingInterval: string; startsAt: string; endsAt?: string | null; planId: string; plan: { name: string } };
  platformRole?: string; firstName?: string; lastName?: string; email?: string; isActive?: boolean; lastLoginAt?: string;
  createdAt?: string; actor?: { email: string }; action?: string; entityType?: string; school?: { name: string }; schoolId?: string;
  queuedAt?: string; heartbeatAt?: string; attemptCount?: number; errorCode?: string;
}
interface Result {
  items: Row[]; total: number; pageSize: number; viewer?: string; checkedAt?: string; database?: string;
  platformFees?: number; pendingSettlements?: number; pendingCount?: number;
  counts?: { status: string; _count: number }[];
  subscriptionReceipts?: number; receiptCount?: number; byStatus?: { status: string; _count: number }[];
  summary?: { total: number; active: number; inactive: number; suspended: number; databases: number;
    plans: { id: string; name: string }[]; modules: { code: string; name: string }[] };
}
const emptyUser = () => ({ platformRole: 'SUPER_ADMIN', email: '', firstName: '', lastName: '', password: '' });
@Component({
  selector: 'app-console-index', imports: [RouterLink, FormsModule, DatePipe, CurrencyPipe, DecimalPipe],
  templateUrl: './console-index.html', styleUrl: './console-index.scss',
})
export class ConsoleIndex {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly api = inject(PlatformConsoleApiService);
  readonly area = this.route.snapshot.data['area'] as Area;
  readonly section = sections[this.area];
  readonly result = signal<Result | null>(null);
  readonly busy = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  filter = '';
  statusFilter = '';
  planFilter = '';
  moduleFilter = '';
  page = 1;
  schoolId = '';
  adding = false;
  editingPlanId: string | null = null;
  planEditor = false;
  catalogPlan = { code: '', name: '', monthlyPrice: '0', halfYearlyPrice: '0', annualPrice: '0', trialDays: 0, minimumStudentCount: 0, studentLimit: 100, isActive: true, version: '' };
  editCatalog(row?: Row) {
    this.editingPlanId = row?.id ?? null;
    this.catalogPlan = { code: row?.code ?? '', name: row?.name ?? '', monthlyPrice: String(row?.monthlyPrice ?? '0'), halfYearlyPrice: String(row?.halfYearlyPrice ?? '0'), annualPrice: String(row?.annualPrice ?? '0'), trialDays: row?.trialDays ?? 0, minimumStudentCount: row?.minimumStudentCount ?? 0, studentLimit: row?.studentLimit ?? 100, isActive: row?.isActive ?? true, version: row?.updatedAt ?? '' };
    this.planEditor = true;
  }
  async saveCatalog() {
    if (this.saving()) return;
    this.saving.set(true); this.error.set(''); this.notice.set('');
    try {
      const { version, ...data } = this.catalogPlan;
      await firstValueFrom(this.editingPlanId
        ? this.api.patch('/console/settings/plans/' + this.editingPlanId + '/catalog', { ...data, version })
        : this.api.post('/console/settings/plans', data));
      this.planEditor = false;
      this.notice.set('Plan saved. Existing quotes and invoices retain their recorded amounts.');
      await this.load();
    } catch (e) { this.error.set(consoleError(e)); }
    finally { this.saving.set(false); }
  }

  confirmUser: Row | null = null;
  user = emptyUser();
  private sequence = 0;
  readonly Math = Math;
  readonly schoolColumns = signal({ domain: true, plan: true, students: true, term: true, database: true, status: true });

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(params => {
      this.filter = params.get('search') ?? '';
      this.statusFilter = params.get('status') ?? '';
      this.planFilter = params.get('planId') ?? '';
      this.moduleFilter = params.get('moduleCode') ?? '';
      this.schoolId = this.area === 'audit' ? (params.get('schoolId') ?? '') : '';
      this.page = Math.max(1, Math.min(1000000, Number(params.get('page')) || 1));
      void this.load();
    });
  }

  go(page: number) {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { search: this.filter.trim() || null, page: page > 1 ? page : null, schoolId: this.schoolId || null,
      status: this.statusFilter || null, planId: this.planFilter || null, moduleCode: this.moduleFilter || null } });
  }

  resetSchoolFilters() { this.filter = ''; this.statusFilter = ''; this.planFilter = ''; this.moduleFilter = ''; this.go(1); }
  toggleColumn(name: 'domain' | 'plan' | 'students' | 'term' | 'database' | 'status') { this.schoolColumns.update(columns => ({ ...columns, [name]: !columns[name] })); }
  schoolStatusClass(status?: string) { return status === 'ACTIVE' ? 'status-active' : status === 'SUSPENDED' ? 'status-suspended' : status === 'FAILED' ? 'status-failed' : 'status-inactive'; }
  exportSchools(rows: Row[]) {
    const csv = [['School','Slug','Domain','Plan','Students','Subscription status','Database','School status'], ...rows.map(row => [row.name, row.slug,
      row.domains?.[0]?.hostname, row.subscription?.plan.name, row.students ?? 'Unavailable', row.subscription?.status, row.databaseProvisioned ? 'Provisioned' : 'Pending', row.status])]
      .map(line => line.map(value => '"' + String(value ?? '').replaceAll('"', '""') + '"').join(',')).join('\r\n');
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
    link.download = 'smart-school-page-' + this.page + '.csv'; link.click(); URL.revokeObjectURL(link.href);
  }

  async load() {
    const key = ++this.sequence;
    this.error.set('');
    this.busy.set(true);
    this.result.set(null);
    try {
      const params: Record<string, string> = { page: String(this.page), search: this.filter };
      if (this.schoolId) params['schoolId'] = this.schoolId;
      if (this.statusFilter) params['status'] = this.statusFilter;
      if (this.planFilter) params['planId'] = this.planFilter;
      if (this.moduleFilter) params['moduleCode'] = this.moduleFilter;
      const response = await firstValueFrom(this.api.get<Result>('/console/' + this.area, { params }));
      if (this.sequence === key) this.result.set(response);
    } catch (error) {
      if (this.sequence === key) this.error.set(consoleError(error));
    } finally {
      if (this.sequence === key) this.busy.set(false);
    }
  }

  transferTarget: Row | null = null;
  transfer = { transferRef: '', settledAt: '' };
  selectTransfer(row: Row) {
    this.transferTarget = row;
    this.transfer = { transferRef: '', settledAt: '' };
  }
  async confirmTransfer() {
    if (!this.transferTarget || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      await firstValueFrom(this.api.patch('/console/settlements/' + this.transferTarget.id + '/transfer', this.transfer));
      this.transferTarget = null;
      this.notice.set('Transfer recorded.');
      await this.load();
    } catch (error) { this.error.set(consoleError(error)); }
    finally { this.saving.set(false); }
  }

  async savePlan(row: Row) {
    if (this.saving()) return;
    this.saving.set(true);
    this.notice.set('');
    this.error.set('');
    try {
      await firstValueFrom(this.api.patch('/console/settings/plans/' + row.id, { days: row.trialDays, version: row.updatedAt }));
      this.notice.set('Default saved for ' + row.name + '.');
      await this.load();
    } catch (error) { this.error.set(consoleError(error)); }
    finally { this.saving.set(false); }
  }

  async saveRole(row: Row) {
    if (this.saving()) return;
    this.saving.set(true); this.error.set('');
    try {
      await firstValueFrom(this.api.patch('/console/users/' + row.id + '/role', { platformRole: row.platformRole }));
      this.notice.set('Role updated and existing refresh sessions revoked.'); await this.load();
    } catch(e) { this.error.set(consoleError(e)); } finally { this.saving.set(false); }
  }

  async saveUser() {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const target = this.confirmUser;
      if (target) {
        await firstValueFrom(this.api.patch('/console/users/' + target.id, { active: !target.isActive }));
      } else {
        await firstValueFrom(this.api.post('/console/users', this.user));
      }
      this.user = emptyUser();
      this.confirmUser = null;
      this.adding = false;
      this.notice.set(target ? 'Account access updated.' : 'Super Admin account created.');
      await this.load();
    } catch (error) {
      this.error.set(consoleError(error));
    } finally { this.saving.set(false); }
  }
}

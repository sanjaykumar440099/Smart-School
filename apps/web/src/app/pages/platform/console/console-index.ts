import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { PlatformShell } from '../platform-shell';

import { consoleError } from './console-error';

const sections = {
  settings: { title: 'Platform settings', intro: 'Configure trial defaults for new school agreements.', icon: 'sliders', filter: '' },
  schools: { title: 'Schools', intro: 'Manage school access, identity and services.', icon: 'buildings', filter: 'School name, slug or domain' },
  users: { title: 'Platform users', intro: 'Manage the administrators who operate Smart School.', icon: 'people', filter: 'Name or email address' },
  health: { title: 'System health', intro: 'Monitor database readiness and school provisioning.', icon: 'activity', filter: 'School name' },
  audit: { title: 'Audit history', intro: 'Review administrative actions across schools.', icon: 'clock-history', filter: 'Action, e.g. school.register' },
  finance: { title: 'Financial reports', intro: 'Review subscription receipts, school payments and settlement availability.', icon: 'wallet2', filter: '' },
};
type Area = keyof typeof sections;
interface Row {
  provider?: string; statementRef?: string; schoolAmount?: string; platformFee?: string; statementDate?: string; settledAt?: string; transferRef?: string;
  code?: string; studentLimit?: number; trialDays?: number; updatedAt?: string;
  id: string; name?: string; domains?: { hostname: string }[]; status?: string; subscription?: { plan: { name: string } };
  firstName?: string; lastName?: string; email?: string; isActive?: boolean; lastLoginAt?: string;
  createdAt?: string; actor?: { email: string }; action?: string; entityType?: string; school?: { name: string }; schoolId?: string;
  queuedAt?: string; heartbeatAt?: string; attemptCount?: number; errorCode?: string;
}
interface Result {
  items: Row[]; total: number; pageSize: number; viewer?: string; checkedAt?: string; database?: string;
  platformFees?: number; pendingSettlements?: number; pendingCount?: number;
  counts?: { status: string; _count: number }[];
  subscriptionReceipts?: number; paidInvoices?: number; byStatus?: { status: string; _count: number }[];
}
const emptyUser = () => ({ email: '', firstName: '', lastName: '', password: '' });
@Component({
  selector: 'app-console-index', imports: [PlatformShell, RouterLink, FormsModule, DatePipe, CurrencyPipe],
  templateUrl: './console-index.html', styleUrl: './console.scss',
})
export class ConsoleIndex {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly http = inject(HttpClient);
  readonly area = this.route.snapshot.data['area'] as Area;
  readonly section = sections[this.area];
  readonly result = signal<Result | null>(null);
  readonly busy = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  filter = '';
  page = 1;
  schoolId = '';
  adding = false;
  confirmUser: Row | null = null;
  user = emptyUser();
  private sequence = 0;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(params => {
      this.filter = params.get('search') ?? '';
      this.schoolId = this.area === 'audit' ? (params.get('schoolId') ?? '') : '';
      this.page = Math.max(1, Math.min(1000000, Number(params.get('page')) || 1));
      void this.load();
    });
  }

  go(page: number) {
    void this.router.navigate([], { relativeTo: this.route, queryParams: { search: this.filter.trim() || null, page: page > 1 ? page : null, schoolId: this.schoolId || null } });
  }

  async load() {
    const key = ++this.sequence;
    this.error.set('');
    this.busy.set(true);
    this.result.set(null);
    try {
      const params: Record<string, string> = { page: String(this.page), search: this.filter };
      if (this.schoolId) params['schoolId'] = this.schoolId;
      const response = await firstValueFrom(this.http.get<Result>('/api/v1/platform/console/' + this.area, { params }));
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
      await firstValueFrom(this.http.patch('/api/v1/platform/console/settlements/' + this.transferTarget.id + '/transfer', this.transfer));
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
      await firstValueFrom(this.http.patch('/api/v1/platform/console/settings/plans/' + row.id, { days: row.trialDays, version: row.updatedAt }));
      this.notice.set('Default saved for ' + row.name + '.');
      await this.load();
    } catch (error) { this.error.set(consoleError(error)); }
    finally { this.saving.set(false); }
  }

  async saveUser() {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.notice.set('');
    try {
      const target = this.confirmUser;
      if (target) {
        await firstValueFrom(this.http.patch('/api/v1/platform/console/users/' + target.id, { active: !target.isActive }));
      } else {
        await firstValueFrom(this.http.post('/api/v1/platform/console/users', this.user));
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

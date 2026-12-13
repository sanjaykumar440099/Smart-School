import { firstValueFrom, timeout } from 'rxjs';
import { PlatformConsoleApiService } from '../services/platform-console-api.service';
import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LanguageService } from '../../../core/i18n/language.service';
import { PlatformReportingService, type Insights, type FleetRow } from '../services/platform-reporting.service';

@Component({
  selector: 'app-platform-dashboard-page',
  imports: [RouterLink, DatePipe, DecimalPipe, CurrencyPipe],
  templateUrl: './platform-dashboard.page.html',
  styleUrl: './platform-dashboard.page.scss',
})
export class PlatformDashboardPage implements OnInit {
  private readonly reports = inject(PlatformReportingService);
  private readonly consoleApi = inject(PlatformConsoleApiService);
  readonly health = signal<{ database: string; counts: { status: string; _count: number }[]; checkedAt: string } | null>(null);
  readonly healthFailure = signal(false);
  readonly healthRows = computed(() => {
    const health = this.health();
    const failed = health?.counts.find(row => row.status === 'FAILED')?._count ?? 0;
    return [
      ['Application server', health ? 'Responding' : this.healthFailure() ? 'Check failed' : 'Checking?'],
      ['Platform database', health?.database ?? (this.healthFailure() ? 'Unknown' : 'Checking?')],
      ['Provisioning queue', health ? failed ? `${failed} failed jobs` : 'No failed jobs' : 'Unknown'],
      ['GPS tracking', this.fleetError() ? 'Unknown' : this.tracked() === null ? 'Checking?' : this.tracked() ? 'Recent fixes received' : 'No recent fixes'],
    ];
  });
  async loadHealth() {
    this.health.set(null);
    this.healthFailure.set(false);
    try { this.health.set(await firstValueFrom(this.consoleApi.get<{ database: string; counts: { status: string; _count: number }[]; checkedAt: string }>('/console/health').pipe(timeout(8000)))); }
    catch { this.healthFailure.set(true); }
  }
  readonly language = inject(LanguageService);
  readonly data = signal<Insights | null>(null);
  readonly fleet = signal<FleetRow[] | null>(null);
  readonly fleetError = signal(false);
  readonly failure = signal('');
  readonly busy = signal(false);
  readonly revPeriod = signal(12);
  readonly growthPeriod = signal(12);
  readonly expanded = signal<number | null>(null);
  readonly colors = ['#4259ff', '#00b9b1', '#ffad00', '#ad59ef', '#819cc6', '#ed6881'];
  readonly revenue = computed(() => this.points('revenue', this.revPeriod()));
  readonly growth = computed(() => this.points('schools', this.growthPeriod()));
  readonly ring = computed(() => {
    const s = this.data();
    if (!s?.registered) return '#e7edf9';
    let offset = 0;
    return (
      'conic-gradient(' +
      s.distribution
        .map((p, i) => {
          const start = offset;
          offset += (p.count / s.registered) * 100;
          return this.colors[i % this.colors.length] + ' ' + start + '% ' + offset + '%';
        })
        .join(',') +
      ')'
    );
  });
  readonly students = computed(() => {
    const rows = this.fleet();
    return rows && rows.every((x) => x.students !== null)
      ? rows.reduce((n, x) => n + (x.students ?? 0), 0)
      : null;
  });
  readonly buses = computed(() => {
    const rows = this.fleet();
    return rows && rows.every((x) => x.buses !== null) ? rows.reduce((n, x) => n + (x.buses ?? 0), 0) : null;
  });
  readonly tracked = computed(() => {
    const rows = this.fleet();
    return rows && rows.every((x) => x.tracked !== null)
      ? rows.reduce((n, x) => n + (x.tracked ?? 0), 0)
      : null;
  });
  t(en: string, hi: string) {
    return this.language.currentLanguage() === 'hi' ? hi : en;
  }
  get greeting() {
    const h = new Date().getHours();
    return h < 12
      ? this.t('Good morning', 'सुप्रभात')
      : h < 18
        ? this.t('Good afternoon', 'नमस्कार')
        : this.t('Good evening', 'शुभ संध्या');
  }
  ngOnInit() {
    void this.load();
    void this.loadFleet();
    void this.loadHealth();
  }
  async load() {
    this.busy.set(true);
    this.failure.set('');
    try {
      this.data.set(await this.reports.overview());
    } catch (error) {
      const message = error instanceof TimeoutError
        ? 'The overview API did not respond within 8 seconds.'
        : error instanceof HttpErrorResponse && error.status === 404
          ? 'This API version does not provide dashboard reporting. Restart the updated Smart School API.'
          : 'Dashboard reporting is temporarily unavailable.';
      this.failure.set(message);
    } finally {
      this.busy.set(false);
    }
  }
  async loadFleet() {
    this.fleetError.set(false);
    try {
      this.fleet.set(await this.reports.fleet());
    } catch {
      this.fleetError.set(true);
    }
  }
  private points(field: 'schools' | 'revenue', period: number) {
    const values = (this.data()?.series ?? []).slice(-period);
    const max = Math.max(1, ...values.map((v) => v[field]));
    const points = values.map((v, i) => ({
      label: new Date(v.key + '-01T00:00:00Z').toLocaleString(this.language.currentLanguage(), {
        month: 'short',
        timeZone: 'UTC',
      }),
      value: v[field],
      x: 4 + (i * 92) / Math.max(1, values.length - 1),
      y: 96 - (v[field] / max) * 89,
    }));
    return { points, max, line: points.map((p) => p.x + ',' + p.y).join(' ') };
  }
  change(value: number | null, baseline: number | undefined): string | null {
    if (value === null || baseline === undefined || baseline === 0) return null;
    const pct = ((value - baseline) / baseline) * 100;
    return (pct > 0 ? '↑ ' : pct < 0 ? '↓ ' : '') + Math.abs(pct).toFixed(1) + '%';
  }
  activityLabel(action: string) {
    return action.split(/[._-]/).join(' ');
  }
}

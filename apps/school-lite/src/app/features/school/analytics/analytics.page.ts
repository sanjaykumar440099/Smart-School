import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { SchoolAnalyticsService } from '../services/school-analytics.service';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

interface AnalyticsSummary {
  period: { from: string; to: string; days: number };
  academicYear: { id: string; name: string } | null;
  students: { active: number; admissions: number; bySection: { className: string; sectionName: string; students: number }[] };
  staff: { active: number };
  attendance: { present: number; late: number; absent: number; excused: number; eligible: number; rate: number | null };
  fees: { collected: number; refunds: number; paymentsRecorded: number; outstanding: number; outstandingInvoices: number; overdue: number; overdueInvoices: number };
  academics: {
    completedExaminations: number;
    scoredMarks: number;
    averageScorePercent: number | null;
    bySubject: { subject: string; scoredMarks: number; averageScorePercent: number }[];
    bySection: { className: string; sectionName: string; scoredMarks: number; averageScorePercent: number }[];
    examinationTrend: { examination: string; completedOn: string; scoredMarks: number; averageScorePercent: number | null }[];
  };
}

interface ScheduledReportRun {
  id: string;
  status: 'QUEUED' | 'RUNNING' | 'SUCCEEDED' | 'FAILED';
  emailStatus: 'NOT_REQUESTED' | 'PENDING' | 'SENT' | 'FAILED';
  emailSentAt: string | null;
  periodStart: string;
  periodEnd: string;
  fileName: string | null;
  errorMessage: string | null;
  queuedAt: string;
  completedAt: string | null;
}

interface ScheduledReport {
  id: string;
  name: string;
  frequency: 'WEEKLY' | 'MONTHLY';
  reportPeriodDays: number;
  dayOfWeek: number | null;
  dayOfMonth: number | null;
  timeOfDay: string;
  timezone: string;
  emailDeliveryEnabled: boolean;
  isActive: boolean;
  nextRunAt: string;
  lastRunAt: string | null;
  runs: ScheduledReportRun[];
}

interface AnalyticsInsightEvidence {
  id: string;
  label: string;
  current: number;
  previous: number | null;
  unit: 'percent' | 'count' | 'INR';
}

interface AnalyticsInsight {
  category: 'strength' | 'attention' | 'opportunity';
  title: string;
  summary: string;
  recommendation: string;
  evidence: AnalyticsInsightEvidence[];
}

interface AnalyticsInsightsResponse {
  period: { from: string; to: string; days: number };
  comparisonPeriod: { from: string; to: string };
  insights: AnalyticsInsight[];
  disclaimer: string;
  message?: string;
}

@Component({
  selector: 'app-school-analytics-page',
  imports: [TranslatePipe, DatePipe, DecimalPipe, FormsModule, RouterLink],
  templateUrl: './analytics.page.html',
  styleUrl: './analytics.page.scss',
})
export class SchoolAnalyticsPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  readonly language = inject(LanguageService);
  private readonly api = inject(SchoolAnalyticsService);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);

  data?: AnalyticsSummary;
  from = this.localDate(this.daysAgo(29));
  to = this.localDate(new Date());
  loading = false;
  exporting = false;
  error = '';
  canManageSchedules = false;
  schedules: ScheduledReport[] = [];
  schedulesLoading = false;
  scheduleSaving = false;
  scheduleActionId: string | null = null;
  downloadingRunId: string | null = null;
  scheduleError = '';
  scheduleSuccess = '';
  emailDeliveryAvailable = false;
  aiInsightsEnabled = false;
  aiInsightsStatusLoaded = false;
  aiInsightsLoading = false;
  aiInsightsError = '';
  aiInsights?: AnalyticsInsightsResponse;
  readonly weekdays = [
    { value: 0, label: 'Sunday' }, { value: 1, label: 'Monday' }, { value: 2, label: 'Tuesday' },
    { value: 3, label: 'Wednesday' }, { value: 4, label: 'Thursday' }, { value: 5, label: 'Friday' }, { value: 6, label: 'Saturday' },
  ];
  readonly monthDays = Array.from({ length: 28 }, (_, index) => index + 1);
  scheduleForm: {
    name: string;
    frequency: 'WEEKLY' | 'MONTHLY';
    reportPeriodDays: number;
    dayOfWeek: number;
    dayOfMonth: number;
    timeOfDay: string;
    timezone: string;
    emailDeliveryEnabled: boolean;
  } = {
    name: 'Weekly school overview',
    frequency: 'WEEKLY',
    reportPeriodDays: 7,
    dayOfWeek: 1,
    dayOfMonth: 1,
    timeOfDay: '08:00',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
    emailDeliveryEnabled: false,
  };

  ngOnInit(): void {
    void this.load();
    void this.loadSchedules();
    void this.loadSchedulePermissions();
    void this.loadAiInsightsStatus();
    void this.loadEmailDeliveryCapabilities();
  }

  async loadSchedulePermissions(): Promise<void> {
    try {
      const dashboard = await firstValueFrom(this.api.get<{ permissions: string[] }>('/dashboard'));
      this.canManageSchedules = dashboard.permissions.includes('school:analytics:manage');
    } catch {
      this.canManageSchedules = false;
    } finally {
      this.changes.markForCheck();
    }
  }

  async load(): Promise<void> {
    this.error = '';
    this.aiInsights = undefined;
    this.aiInsightsError = '';
    if (!this.from || !this.to || this.from > this.to) {
      this.error = 'Choose a valid date range.';
      return;
    }

    this.loading = true;
    try {
      this.data = await firstValueFrom(this.api.get<AnalyticsSummary>('/analytics', {
        params: { from: this.from, to: this.to, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
      }));
    } catch {
      this.error = 'Analytics could not be loaded. Check your access and try again.';
    } finally {
      this.loading = false;
      this.changes.markForCheck();
    }
  }

  async loadAiInsightsStatus(): Promise<void> {
    this.aiInsightsStatusLoaded = false;
    try {
      const status = await firstValueFrom(this.api.get<{ enabled: boolean }>('/analytics/insights/status'));
      this.aiInsightsEnabled = status.enabled;
    } catch {
      this.aiInsightsEnabled = false;
    } finally {
      this.aiInsightsStatusLoaded = true;
      this.changes.markForCheck();
    }
  }

  async generateAiInsights(): Promise<void> {
    if (!this.aiInsightsEnabled || this.aiInsightsLoading || !this.data) return;
    this.aiInsightsLoading = true;
    this.aiInsightsError = '';
    this.aiInsights = undefined;
    try {
      this.aiInsights = await firstValueFrom(this.api.get<AnalyticsInsightsResponse>('/analytics/insights', {
        params: { from: this.from, to: this.to, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
      }));
    } catch {
      this.aiInsightsError = 'Insights could not be generated. Try again later.';
    } finally {
      this.aiInsightsLoading = false;
      this.changes.markForCheck();
    }
  }

  formatInsightValue(evidence: AnalyticsInsightEvidence, value: number): string {
    if (evidence.unit === 'INR') return this.currency(value);
    if (evidence.unit === 'percent') return `${value.toFixed(1)}%`;
    return new Intl.NumberFormat('en-IN').format(value);
  }

  setRange(days: number): void {
    const end = new Date();
    this.to = this.localDate(end);
    this.from = this.localDate(this.daysAgo(days - 1, end));
    void this.load();
  }

  frequencyChanged(): void {
    this.scheduleForm.reportPeriodDays = this.scheduleForm.frequency === 'WEEKLY' ? 7 : 30;
  }

  async loadSchedules(): Promise<void> {
    this.schedulesLoading = true;
    this.scheduleError = '';
    try {
      this.schedules = await firstValueFrom(this.api.get<ScheduledReport[]>('/analytics/schedules'));
    } catch {
      this.scheduleError = 'Scheduled reports could not be loaded. Check your access and try again.';
    } finally {
      this.schedulesLoading = false;
      this.changes.markForCheck();
    }
  }

  async loadEmailDeliveryCapabilities(): Promise<void> {
    try {
      const capabilities = await firstValueFrom(this.api.get<{ emailDeliveryAvailable: boolean }>('/analytics/schedules/email-capabilities'));
      this.emailDeliveryAvailable = capabilities.emailDeliveryAvailable;
    } catch {
      this.emailDeliveryAvailable = false;
    } finally {
      this.changes.markForCheck();
    }
  }

  async createSchedule(): Promise<void> {
    this.scheduleError = '';
    this.scheduleSuccess = '';
    this.scheduleSaving = true;
    try {
      const payload = {
        name: this.scheduleForm.name.trim(),
        frequency: this.scheduleForm.frequency,
        reportPeriodDays: this.scheduleForm.reportPeriodDays,
        dayOfWeek: this.scheduleForm.frequency === 'WEEKLY' ? this.scheduleForm.dayOfWeek : undefined,
        dayOfMonth: this.scheduleForm.frequency === 'MONTHLY' ? this.scheduleForm.dayOfMonth : undefined,
        timeOfDay: this.scheduleForm.timeOfDay,
        timezone: this.scheduleForm.timezone,
        emailDeliveryEnabled: this.emailDeliveryAvailable && this.scheduleForm.emailDeliveryEnabled,
      };
      await firstValueFrom(this.api.post('/analytics/schedules', payload));
      this.scheduleSuccess = 'Report schedule created.';
      await this.loadSchedules();
    } catch {
      this.scheduleError = 'The report schedule could not be created. Check the schedule details and try again.';
    } finally {
      this.scheduleSaving = false;
      this.changes.markForCheck();
    }
  }

  async toggleSchedule(schedule: ScheduledReport): Promise<void> {
    this.scheduleActionId = schedule.id;
    this.scheduleError = '';
    this.scheduleSuccess = '';
    try {
      await firstValueFrom(this.api.patch(`/analytics/schedules/${schedule.id}`, { isActive: !schedule.isActive }));
      this.scheduleSuccess = schedule.isActive ? 'Report schedule paused.' : 'Report schedule resumed.';
      await this.loadSchedules();
    } catch {
      this.scheduleError = 'The report schedule could not be updated.';
    } finally {
      this.scheduleActionId = null;
      this.changes.markForCheck();
    }
  }

  async toggleScheduleEmail(schedule: ScheduledReport): Promise<void> {
    const enabled = !schedule.emailDeliveryEnabled;
    if (enabled && !this.emailDeliveryAvailable) return;
    this.scheduleActionId = schedule.id;
    this.scheduleError = '';
    this.scheduleSuccess = '';
    try {
      await firstValueFrom(this.api.patch(`/analytics/schedules/${schedule.id}/email-delivery`, { emailDeliveryEnabled: enabled }));
      this.scheduleSuccess = enabled ? 'Report-ready email enabled.' : 'Report-ready email disabled.';
      await this.loadSchedules();
    } catch {
      this.scheduleError = 'The report email setting could not be updated.';
    } finally {
      this.scheduleActionId = null;
      this.changes.markForCheck();
    }
  }

  async runScheduleNow(schedule: ScheduledReport): Promise<void> {
    this.scheduleActionId = schedule.id;
    this.scheduleError = '';
    this.scheduleSuccess = '';
    try {
      await firstValueFrom(this.api.post(`/analytics/schedules/${schedule.id}/run`, {}));
      this.scheduleSuccess = 'Report queued. It will appear in history after processing.';
      await this.loadSchedules();
    } catch {
      this.scheduleError = 'The report could not be queued. Check whether another run is already in progress.';
    } finally {
      this.scheduleActionId = null;
      this.changes.markForCheck();
    }
  }

  async downloadScheduledRun(schedule: ScheduledReport, run: ScheduledReportRun): Promise<void> {
    this.downloadingRunId = run.id;
    this.scheduleError = '';
    try {
      const blob = await firstValueFrom(this.api.getBlob(
        `/analytics/schedules/${schedule.id}/runs/${run.id}/download`,
      ));
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = run.fileName || `school-analytics-${run.periodStart}-to-${run.periodEnd}.csv`;
      anchor.hidden = true;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    } catch {
      this.scheduleError = 'The report file could not be downloaded.';
    } finally {
      this.downloadingRunId = null;
      this.changes.markForCheck();
    }
  }

  attendanceWidth(count: number): number {
    if (!this.data?.attendance.eligible) return 0;
    return Math.min(100, (count / this.data.attendance.eligible) * 100);
  }

  currency(value: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value);
  }

  async downloadCsv(): Promise<void> {
    if (!this.data || this.exporting) return;
    this.exporting = true;
    try {
      const rows: (string | number)[][] = [
        ['Smart School analytics'],
        ['Report period', this.data.period.from, this.data.period.to],
        ['Academic year', this.data.academicYear?.name ?? 'Not configured'],
        [],
        ['Metric', 'Value'],
        ['Active students', this.data.students.active],
        ['Admissions in period', this.data.students.admissions],
        ['Active staff', this.data.staff.active],
        ['Attendance rate (%)', this.data.attendance.rate ?? 'No attendance recorded'],
        ['Present marks', this.data.attendance.present],
        ['Late marks', this.data.attendance.late],
        ['Absent marks', this.data.attendance.absent],
        ['Excused marks', this.data.attendance.excused],
        ['Net fee collection (INR)', this.data.fees.collected],
        ['Refunds recorded (INR)', this.data.fees.refunds],
        ['Outstanding invoices (INR)', this.data.fees.outstanding],
        ['Overdue invoices (INR)', this.data.fees.overdue],
        ['Completed examinations', this.data.academics.completedExaminations],
        ['Average exam score (%)', this.data.academics.averageScorePercent ?? 'No scored marks'],
        [],
        ['Class', 'Section', 'Active students'],
        ...this.data.students.bySection.map((row) => [row.className, row.sectionName, row.students]),
        [],
        ['Academic performance by subject'],
        ['Subject', 'Scored marks', 'Average score (%)'],
        ...this.data.academics.bySubject.map((row) => [row.subject, row.scoredMarks, row.averageScorePercent]),
        [],
        ['Academic performance by class section'],
        ['Class', 'Section', 'Scored marks', 'Average score (%)'],
        ...this.data.academics.bySection.map((row) => [row.className, row.sectionName, row.scoredMarks, row.averageScorePercent]),
        [],
        ['Recent examination performance'],
        ['Examination', 'Completed on', 'Scored marks', 'Average score (%)'],
        ...this.data.academics.examinationTrend.map((row) => [row.examination, row.completedOn, row.scoredMarks, row.averageScorePercent ?? 'No scored marks']),
      ];
      const csv = rows.map((row) => row.map((value) => this.csvCell(value)).join(',')).join('\r\n');
      const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' });
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = `school-analytics-${this.data.period.from}-to-${this.data.period.to}.csv`;
      anchor.hidden = true;
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
    } finally {
      this.exporting = false;
    }
  }

  logout(): void {
    this.sessions.clear();
    void this.router.navigateByUrl('/login');
  }

  private csvCell(value: string | number): string {
    const text = typeof value === 'string' && /^[\s\u0000-\u001f]*[=+\-@]/.test(value) ? `'${value}` : String(value);
    return `"${text.replaceAll('"', '""')}"`;
  }

  private daysAgo(days: number, from = new Date()): Date {
    const result = new Date(from);
    result.setDate(result.getDate() - days);
    return result;
  }

  private localDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
}

import { DecimalPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

interface AnalyticsSummary {
  period: { from: string; to: string; days: number };
  academicYear: { id: string; name: string } | null;
  students: { active: number; admissions: number; bySection: { className: string; sectionName: string; students: number }[] };
  staff: { active: number };
  attendance: { present: number; late: number; absent: number; excused: number; eligible: number; rate: number | null };
  fees: { collected: number; refunds: number; paymentsRecorded: number; outstanding: number; outstandingInvoices: number; overdue: number; overdueInvoices: number };
  academics: { completedExaminations: number; scoredMarks: number; averageScorePercent: number | null };
}

@Component({
  selector: 'app-school-analytics-page',
  imports: [DecimalPipe, FormsModule, RouterLink],
  templateUrl: './analytics.page.html',
  styleUrl: './analytics.page.scss',
})
export class SchoolAnalyticsPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);

  data?: AnalyticsSummary;
  from = this.localDate(this.daysAgo(29));
  to = this.localDate(new Date());
  loading = false;
  exporting = false;
  error = '';

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error = '';
    if (!this.from || !this.to || this.from > this.to) {
      this.error = 'Choose a valid date range.';
      return;
    }

    this.loading = true;
    try {
      this.data = await firstValueFrom(this.http.get<AnalyticsSummary>('/api/v1/school/analytics', {
        params: { from: this.from, to: this.to, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC' },
      }));
    } catch {
      this.error = 'Analytics could not be loaded. Check your access and try again.';
    } finally {
      this.loading = false;
    }
  }

  setRange(days: number): void {
    const end = new Date();
    this.to = this.localDate(end);
    this.from = this.localDate(this.daysAgo(days - 1, end));
    void this.load();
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
    return `"${String(value).replaceAll('"', '""')}"`;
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

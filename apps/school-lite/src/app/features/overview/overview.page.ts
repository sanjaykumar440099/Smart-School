import { LanguageService } from "../../core/i18n/language.service";
import { TranslatePipe } from "@ngx-translate/core";
import "@angular/common/locales/global/en-IN";
import { Component, effect, inject } from "@angular/core";
import { AsyncPipe, CurrencyPipe, DatePipe } from "@angular/common";
import { RouterLink } from "@angular/router";
import { SchoolOverviewService } from "./services/school-overview.service";
import { TenantBrandingService } from "../../core/tenant/tenant-branding.service";
import { SessionService } from "../../core/auth/session.service";
import { SchoolDashboardService } from "../school/services/school-dashboard.service";

@Component({
  selector: "app-school-overview",
  imports: [TranslatePipe, AsyncPipe, CurrencyPipe, DatePipe, RouterLink],
  templateUrl: "./overview.page.html",
  styleUrl: "./overview.page.scss",
})
export class OverviewPage {
  readonly language = inject(LanguageService);
  readonly brand = inject(TenantBrandingService);
  readonly session = inject(SessionService);
  private readonly dashboard = inject(SchoolDashboardService);
  private readonly overviewService = inject(SchoolOverviewService);
  overview = this.overviewService.load();
  readonly today = new Date();
  constructor() {
    effect(() => {
      this.dashboard.scopeKey();
      this.overview = this.overviewService.load(
        this.dashboard.selectedAcademicYearId(),
      );
    });
  }
  get Math() {
    return Math;
  }
  greeting(): string {
    const hour = new Date().getHours();
    return hour < 12
      ? "Good morning"
      : hour < 17
        ? "Good afternoon"
        : "Good evening";
  }
  roleLabel(role: string): string {
    return (
      (
        {
          SCHOOL_ADMIN: "school_admin",
          SCHOOL_FINANCE: "finance_administrator",
          TEACHER: "teacher",
          PARENT: "parent",
        } as Record<string, string>
      )[role] ?? "school_admin"
    );
  }
  statusLabel(status: string | undefined): string {
    return (
      (
        {
          ACTIVE: "school_status_active",
          PROVISIONING: "school_status_provisioning",
          SUSPENDED: "school_status_suspended",
          ARCHIVED: "school_status_archived",
          FAILED: "school_status_failed",
        } as Record<string, string>
      )[status ?? ""] ?? ""
    );
  }
  eventTypeLabel(type: string): string {
    return (
      (
        {
          HOLIDAY: "event_type_holiday",
          SCHOOL_EVENT: "event_type_school_event",
          EXAM: "event_type_exam",
          MEETING: "event_type_meeting",
          OTHER: "event_type_other",
        } as Record<string, string>
      )[type] ?? "event_type_other"
    );
  }
  attendancePercent(attendance: {
    rate: number | null;
    eligible: number;
  }): number {
    return attendance.eligible ? Math.round(attendance.rate ?? 0) : 0;
  }
  attendanceSegments(data: {
    attendance: { present: number; absent: number; excused: number } | null;
    activeStudents: number | null;
  }) {
    const present = data.attendance?.present ?? 0;
    const absent = data.attendance?.absent ?? 0;
    const excused = data.attendance?.excused ?? 0;
    const total = Math.max(
      data.activeStudents ?? 0,
      present + absent + excused,
      1,
    );
    return {
      present: Math.min(100, (present * 100) / total),
      absent: Math.min(100, (absent * 100) / total),
      excused: Math.min(100, (excused * 100) / total),
    };
  }
  unmarkedCount(data: {
    activeStudents: number | null;
    attendance: { marked: number } | null;
  }): number | string {
    return data.activeStudents === null || !data.attendance
      ? "—"
      : Math.max(0, data.activeStudents - data.attendance.marked);
  }
  setAcademicYear(value: string): void {
    this.dashboard.selectedAcademicYearId.set(value);
  }
  retry(): void {
    this.overviewService.reset();
    this.dashboard.refresh();
    this.overview = this.overviewService.load();
  }
  feeWidths(
    collected: number,
    outstanding: number,
  ): { collected: number; outstanding: number } {
    const total = collected + outstanding;
    return total > 0
      ? {
          collected: Math.round((100 * collected) / total),
          outstanding: Math.round((100 * outstanding) / total),
        }
      : { collected: 0, outstanding: 0 };
  }
  strengthPercent(value: number, rows: { students: number }[]): number {
    return Math.round(
      (value / Math.max(...rows.map((row) => row.students), 1)) * 100,
    );
  }
}

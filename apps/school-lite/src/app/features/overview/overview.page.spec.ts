import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";
import { inject, signal } from "@angular/core";
import { describe, expect, it, vi } from "vitest";
import { of, Subject } from "rxjs";
import english from "../../../../public/assets/i18n/en.json";
import hindi from "../../../../public/assets/i18n/hi.json";
import { LanguageService } from "../../core/i18n/language.service";
import { SessionService } from "../../core/auth/session.service";
import { TenantBrandingService } from "../../core/tenant/tenant-branding.service";
import { SchoolDashboardService } from "../school/services/school-dashboard.service";
import { OverviewPage } from "./overview.page";
import { SchoolOverviewService } from "./services/school-overview.service";

const data = {
  school: {
    id: "school-1",
    name: "Test School",
    slug: "test-school",
    status: "ACTIVE",
  },
  role: "SCHOOL_ADMIN",
  access: {
    dashboard: true,
    analytics: true,
    attendance: false,
    attendanceManage: false,
    fees: true,
    staff: false,
    staffManage: false,
    students: false,
    studentsManage: false,
    communications: false,
    communicationsManage: false,
    exams: false,
    transportManage: false,
    inventory: false,
    library: false,
    learning: false,
  },
  summary: null,
  month: {
    students: { active: 1, admissions: 0, bySection: [] },
    fees: { collected: 100000, outstanding: 215000 },
  },
  todayAttendance: null,
  trend: null,
  students: null,
  staff: null,
  fees: {
    academicYears: [{ id: "year-1", name: "2026-27", isCurrent: true }],
    academicYearId: "year-1",
    summary: { collected: 100000, outstanding: 215000 },
  },
  exams: null,
  transport: null,
  communications: null,
  events: null,
  academicYears: [],
  selectedAcademicYearId: "year-1",
  selectedYear: "2026-27",
  monthlyCollected: 100000,
  annualCollected: 100000,
  pendingFees: 215000,
  activeBuses: null,
  upcomingExams: null,
  attendance: null,
  classStrength: null,
  admissions: null,
  activeStudents: null,
  activeStaff: null,
  notices: null,
  unreadCount: 0,
};

function setup(viewData = data, response = of(viewData)) {
  const year = signal("");
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideTranslateService(),
      {
        provide: SchoolOverviewService,
        useValue: { load: () => response },
      },
      {
        provide: SchoolDashboardService,
        useValue: { selectedAcademicYearId: year, scopeKey: signal("") },
      },
      {
        provide: TenantBrandingService,
        useValue: { schoolName: () => "Test School" },
      },
      {
        provide: SessionService,
        useValue: { session: () => ({ role: "SCHOOL_ADMIN" }) },
      },
      {
        provide: LanguageService,
        useFactory: () => {
          const translate = inject(TranslateService);
          return {
            currentLanguage: () => translate.currentLang(),
            locale: () =>
              translate.currentLang() === "hi" ? "hi-IN" : "en-IN",
          };
        },
      },
    ],
  });
  const translations = TestBed.inject(TranslateService);
  translations.setTranslation("en", english);
  translations.setTranslation("hi", hindi);
  translations.use("en");
  const view = TestBed.createComponent(OverviewPage);
  view.detectChanges();
  return { view, translations };
}

describe("OverviewPage", () => {
  it("shows one localized loader only while the overview is pending", () => {
    const pending = new Subject<typeof data>();
    const { view, translations } = setup(data, pending.asObservable());
    const status = view.nativeElement.querySelector(".dashboard-loading");
    expect(status.getAttribute("role")).toBe("status");
    expect(status.textContent).toContain(english.loading_school_overview);
    translations.use("hi");
    view.detectChanges();
    expect(status.textContent).toContain(hindi.loading_school_overview);
    translations.use("en");
    pending.next(data);
    view.detectChanges();
    expect(view.nativeElement.querySelector(".dashboard-loading")).toBeNull();
    expect(view.nativeElement.querySelector(".welcome-banner")).toBeTruthy();
    pending.complete();
  });

  it("formats fee values with Indian digit grouping and labels annual totals accurately", () => {
    const { view } = setup();
    expect(view.nativeElement.textContent).toContain("2,15,000");
    expect(view.nativeElement.textContent).toContain(
      english.fees_collected_this_month,
    );
    expect(view.nativeElement.textContent).toContain(
      "Academic-year totals from issued invoices",
    );
  });

  it("shows an unavailable state when dashboard access is not granted and supports Hindi", () => {
    const restricted = {
      ...data,
      access: { ...data.access, dashboard: false, fees: false },
    };
    const { view, translations } = setup(restricted);
    expect(view.nativeElement.textContent).toContain(
      english.school_analytics_are_unavailable,
    );
    translations.use("hi");
    view.detectChanges();
    expect(view.nativeElement.textContent).toContain(
      hindi.school_analytics_are_unavailable,
    );
    expect(TestBed.inject(LanguageService).locale()).toBe("hi-IN");
  });
});

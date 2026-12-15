import { Injectable, inject } from "@angular/core";
import { HttpClient, HttpParams } from "@angular/common/http";
import { catchError, forkJoin, map, of, shareReplay, switchMap } from "rxjs";
import {
  SchoolDashboardService,
  type SchoolDashboardAccess,
} from "../../school/services/school-dashboard.service";
interface AttendanceRow {
  date: string;
  PRESENT: number;
  LATE: number;
  ABSENT: number;
  EXCUSED: number;
  totalMarked: number;
}
interface AnalyticsSummary {
  fees: { collected: number; outstanding: number };
  students: {
    active: number;
    admissions: number;
    bySection: { className: string; sectionName: string; students: number }[];
  };
}
interface AcademicYear {
  id: string;
  name: string;
  isCurrent: boolean;
}
interface FeeOverview {
  academicYears: AcademicYear[];
  academicYearId: string | null;
  summary: { collected: number; outstanding: number };
}
interface CalendarEvent {
  id: string;
  startDate: string;
  endDate: string;
  startTime: string | null;
  eventType: string;
  status: string;
  section: { name: string; schoolClass: { name: string } } | null;
  translations: { language: string; title: string }[];
  title: string;
}

function localDate(date: Date): string {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

@Injectable({ providedIn: "root" })
export class SchoolOverviewService {
  private readonly http = inject(HttpClient);
  private readonly dashboard = inject(SchoolDashboardService);
  private baseResult?: ReturnType<SchoolOverviewService["loadRequest"]>;
  private readonly selectedYearCache = new Map<
    string,
    ReturnType<SchoolOverviewService["loadRequest"]>
  >();
  private cachedScope = "";

  load(academicYearId = "") {
    const scope = this.dashboard.scopeKey();
    if (scope !== this.cachedScope) {
      this.cachedScope = scope;
      this.baseResult = undefined;
      this.selectedYearCache.clear();
    }
    this.baseResult ??= this.loadRequest().pipe(
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    if (!academicYearId) return this.baseResult;
    if (!this.selectedYearCache.has(academicYearId)) {
      const selected = this.baseResult
        .pipe(
          switchMap((data) => {
            if (data.fees?.academicYearId === academicYearId) return of(data);
            return this.http
              .get<FeeOverview>("/api/v1/school/fees", {
                params: new HttpParams().set("academicYearId", academicYearId),
              })
              .pipe(
                catchError(() => of(null)),
                map((fees) => ({
                  ...data,
                  fees,
                  selectedAcademicYearId:
                    fees?.academicYearId ?? academicYearId,
                  selectedYear:
                    fees?.academicYears.find(
                      (year) => year.id === fees.academicYearId,
                    )?.name ??
                    data.academicYears.find(
                      (year) => year.id === academicYearId,
                    )?.name ??
                    null,
                  annualCollected: fees?.summary.collected ?? null,
                  pendingFees: fees?.summary.outstanding ?? null,
                  academicYears: fees?.academicYears ?? data.academicYears,
                  yearFeesUnavailable: !fees,
                })),
              );
          }),
        )
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));
      this.selectedYearCache.set(academicYearId, selected);
    }
    return this.selectedYearCache.get(academicYearId)!;
  }

  private loadRequest() {
    const now = new Date();
    const to = localDate(now);
    const weekStart = new Date(now);
    weekStart.setDate(now.getDate() - 6);
    const monthStart = localDate(
      new Date(now.getFullYear(), now.getMonth(), 1),
    );
    const base = "/api/v1/school";

    return this.dashboard.dashboard().pipe(
      catchError(() =>
        of<SchoolDashboardAccess>({
          school: { id: "", name: "", slug: "", status: "" },
          role: "",
          userId: "",
          permissions: [],
          enabledModules: [],
        }),
      ),
      map((info) => {
        const module = (name: string) => info.enabledModules.includes(name);
        const permission = (name: string) => info.permissions.includes(name);
        return {
          school: info.school,
          role: info.role,
          access: {
            dashboard:
              module("dashboard") && permission("school:dashboard:read"),
            analytics:
              module("analytics") && permission("school:analytics:read"),
            attendance:
              module("attendance") && permission("school:attendance:read"),
            attendanceManage:
              module("attendance") && permission("school:attendance:manage"),
            fees: module("fees") && permission("school:fees:read"),
            staff: module("staff") && permission("school:staff:read"),
            staffManage: module("staff") && permission("school:staff:manage"),
            students:
              module("admissions") && permission("school:students:read"),
            studentsManage:
              module("admissions") && permission("school:students:manage"),
            communications:
              module("communications") &&
              permission("school:communications:read"),
            communicationsManage:
              module("communications") &&
              permission("school:communications:manage"),
            exams: module("examinations") && permission("school:exams:read"),
            transportManage:
              module("transport") && permission("school:transport:manage"),
            inventory:
              module("inventory") && permission("school:inventory:read"),
            library: module("library") && permission("school:library:read"),
            learning: module("learning") && permission("school:learning:read"),
          },
        };
      }),
      switchMap(({ school, role, access }) => {
        const analytics = (from: string) =>
          this.http
            .get<AnalyticsSummary>(base + "/analytics", {
              params: {
                from,
                to,
                timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
              },
            })
            .pipe(catchError(() => of(null)));
        return forkJoin({
          school: of(school),
          role: of(role),
          access: of(access),
          month: access.analytics ? analytics(monthStart) : of(null),
          todayAttendance: access.attendance
            ? this.http
                .get<{ rows: AttendanceRow[] }>(base + "/attendance/reports", {
                  params: { kind: "STUDENT", from: to, to },
                })
                .pipe(
                  map(({ rows }) => rows[0] ?? null),
                  catchError(() => of(null)),
                )
            : of(null),
          trend: access.attendance
            ? this.http
                .get<{ rows: AttendanceRow[] }>(base + "/attendance/reports", {
                  params: { kind: "STUDENT", from: localDate(weekStart), to },
                })
                .pipe(
                  map(({ rows }) =>
                    rows.map((row) => ({
                      date: row.date,
                      present: row.PRESENT + row.LATE,
                      absent: row.ABSENT,
                      eligible: row.PRESENT + row.LATE + row.ABSENT,
                      rate:
                        row.PRESENT + row.LATE + row.ABSENT
                          ? Math.round(
                              (100 * (row.PRESENT + row.LATE)) /
                                (row.PRESENT + row.LATE + row.ABSENT),
                            )
                          : null,
                    })),
                  ),
                  catchError(() => of(null)),
                )
            : of(null),
          students: access.students
            ? this.http
                .get<{
                  activeStudents: number;
                  classes: number;
                  currentAcademicYear: AcademicYear | null;
                }>(base + "/students/summary")
                .pipe(catchError(() => of(null)))
            : of(null),
          staff: access.staff
            ? this.http
                .get<{
                  activeTeachers: number;
                  activeOtherStaff: number;
                  subjects: number;
                  assignments: number;
                }>(base + "/staff/summary")
                .pipe(catchError(() => of(null)))
            : of(null),
          fees: access.fees
            ? this.http
                .get<FeeOverview>(base + "/fees")
                .pipe(catchError(() => of(null)))
            : of(null),
          exams: access.exams
            ? this.http
                .get<{
                  examinations: {
                    id: string;
                    name: string;
                    startDate: string;
                    endDate: string;
                    status: string;
                  }[];
                }>(base + "/examinations")
                .pipe(catchError(() => of(null)))
            : of(null),
          transport: access.transportManage
            ? this.http
                .get<{ vehicles: { status: string }[] }>(
                  base + "/transport/admin",
                )
                .pipe(catchError(() => of(null)))
            : of(null),
          communications: access.communications
            ? this.dashboard.notifications().pipe(catchError(() => of(null)))
            : of(null),
          events: access.communicationsManage
            ? this.http
                .get<{ events: CalendarEvent[] }>(
                  base + "/communications/admin",
                )
                .pipe(
                  map((result) => result.events),
                  catchError(() => of(null)),
                )
            : of(null),
          academicYears: access.students
            ? this.dashboard
                .academicYears()
                .pipe(catchError(() => of([] as AcademicYear[])))
            : of([] as AcademicYear[]),
        });
      }),
      map((result) => {
        const attendance = result.todayAttendance;
        const future =
          result.exams?.examinations
            .filter(
              (exam) =>
                ["SCHEDULED", "MARKS_ENTRY"].includes(exam.status) &&
                new Date(exam.endDate + "T23:59:59") >= now,
            )
            .slice(0, 4) ?? null;
        const events =
          result.events
            ?.filter(
              (event) =>
                event.status === "SCHEDULED" &&
                new Date(event.endDate + "T23:59:59") >= now,
            )
            .slice(0, 5)
            .map((event) => ({
              ...event,
              titleHi:
                event.translations.find((item) => item.language === "hi")
                  ?.title ?? null,
            })) ?? null;
        return {
          ...result,
          selectedAcademicYearId:
            result.fees?.academicYearId ??
            (result.academicYears.find((year) => year.isCurrent)?.id || null),
          selectedYear:
            result.fees?.academicYears.find(
              (year) => year.id === result.fees?.academicYearId,
            )?.name ??
            result.academicYears.find(
              (year) => year.id === result.fees?.academicYearId,
            )?.name ??
            result.students?.currentAcademicYear?.name ??
            null,
          yearFeesUnavailable: result.access.fees && !result.fees,
          academicYears: result.fees?.academicYears ?? result.academicYears,
          monthlyCollected: result.month?.fees.collected ?? null,
          annualCollected: result.fees?.summary.collected ?? null,
          pendingFees: result.fees?.summary.outstanding ?? null,
          activeBuses:
            result.transport?.vehicles.filter(
              (vehicle) => vehicle.status === "ACTIVE",
            ).length ?? null,
          upcomingExams: future,
          attendance: attendance
            ? {
                present: attendance.PRESENT + attendance.LATE,
                absent: attendance.ABSENT,
                excused: attendance.EXCUSED,
                marked: attendance.totalMarked,
                eligible:
                  attendance.PRESENT + attendance.LATE + attendance.ABSENT,
                rate:
                  attendance.PRESENT + attendance.LATE + attendance.ABSENT
                    ? Math.round(
                        (100 * (attendance.PRESENT + attendance.LATE)) /
                          (attendance.PRESENT +
                            attendance.LATE +
                            attendance.ABSENT),
                      )
                    : null,
              }
            : null,
          trend: result.trend,
          classStrength: result.month?.students.bySection ?? null,
          admissions: result.month?.students.admissions ?? null,
          activeStudents:
            result.students?.activeStudents ??
            result.month?.students.active ??
            null,
          activeStaff: result.staff
            ? result.staff.activeTeachers + result.staff.activeOtherStaff
            : null,
          events,
          notices: result.communications?.items ?? null,
          unreadCount: result.communications?.unreadCount ?? 0,
        };
      }),
    );
  }
}

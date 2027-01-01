import { Injectable } from "@angular/core";
import { ApiClientService } from "../../../core/http/api-client.service";
import { Observable, shareReplay, tap } from "rxjs";
import { signal } from "@angular/core";

export interface SchoolDashboardAccess {
  school: { id: string; name: string; slug: string; status: string };
  role: string;
  userId: string;
  permissions: string[];
  enabledModules: string[];
  loadError?: boolean;
}

export interface AcademicYearRecord {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
  closedAt?: string | null;
  archivedAt?: string | null;
}

@Injectable({ providedIn: "root" })
export class SchoolDashboardService extends ApiClientService {
  protected readonly apiRoot = "/api/v1/school";
  private overviewRequest?: Observable<SchoolDashboardAccess>;
  private academicYearsRequest?: Observable<AcademicYearRecord[]>;
  private notificationsRequest?: Observable<{
    items: {
      id: string;
      title: string;
      titleHi?: string | null;
      createdAt: string;
      kind: string;
    }[];
    unreadCount: number;
  }>;
  private generation = 0;
  selectYear(id: string) {
    if (!this.academicYearsState().some((y) => y.id === id)) return;
    this.selectedAcademicYearId.set(id);
    if (this.sessionScope)
      try {
        sessionStorage.setItem("school-year:" + this.sessionScope, id);
      } catch {
        /* Storage may be unavailable. */
      }
  }
  preferredYear(years: { id: string; isCurrent?: boolean }[]) {
    let selected = this.selectedAcademicYearId();
    if (!selected && this.sessionScope)
      try {
        selected =
          sessionStorage.getItem("school-year:" + this.sessionScope) ?? "";
      } catch {
        /* Private browsing. */
      }
    return (
      years.find((y) => y.id === selected)?.id ??
      years.find((y) => y.isCurrent)?.id ??
      years.find((y) => !("archivedAt" in y && y.archivedAt))?.id ??
      years[0]?.id ??
      ""
    );
  }
  private sessionScope = "";
  readonly scopeKey = signal("");
  readonly selectedAcademicYearId = signal("");
  readonly academicYearsState = signal<AcademicYearRecord[]>([]);

  setSessionScope(schoolId?: string, userId?: string): void {
    const nextScope = schoolId && userId ? `${schoolId}:${userId}` : "";
    if (this.sessionScope === nextScope) return;
    if (!nextScope && this.sessionScope)
      try {
        sessionStorage.removeItem("school-year:" + this.sessionScope);
      } catch {
        /* Storage unavailable. */
      }
    this.sessionScope = nextScope;
    this.scopeKey.set(nextScope);
    this.overviewRequest = undefined;
    this.generation++;
    this.academicYearsRequest = undefined;
    this.notificationsRequest = undefined;
    this.selectedAcademicYearId.set("");
    this.academicYearsState.set([]);
  }

  refresh(): void {
    // A sidebar revision or overview retry stays within the same school session.
    this.overviewRequest = undefined;
    this.notificationsRequest = undefined;
    this.scopeKey.set(`${this.sessionScope}:${Date.now()}`);
  }

  dashboard(): Observable<SchoolDashboardAccess> {
    return (this.overviewRequest ??= this.get<SchoolDashboardAccess>(
      "/dashboard",
    ).pipe(shareReplay({ bufferSize: 1, refCount: false })));
  }

  academicYears(): Observable<AcademicYearRecord[]> {
    const version = this.generation;
    return (this.academicYearsRequest ??= this.get<AcademicYearRecord[]>(
      "/academic-years",
    ).pipe(
      tap((years) => {
        if (version === this.generation) {
          this.academicYearsState.set(years);
          this.selectedAcademicYearId.set(this.preferredYear(years));
        }
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    ));
  }

  refreshAcademicYears(): Observable<AcademicYearRecord[]> {
    this.generation++;
    this.academicYearsRequest = undefined;
    return this.academicYears();
  }

  notifications(): Observable<{
    items: {
      id: string;
      title: string;
      titleHi?: string | null;
      createdAt: string;
      kind: string;
    }[];
    unreadCount: number;
  }> {
    return (this.notificationsRequest ??= this.get<{
      items: {
        id: string;
        title: string;
        titleHi?: string | null;
        createdAt: string;
        kind: string;
      }[];
      unreadCount: number;
    }>("/communications/notifications").pipe(
      shareReplay({ bufferSize: 1, refCount: false }),
    ));
  }
}

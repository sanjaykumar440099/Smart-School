import { Injectable } from "@angular/core";
import { ApiClientService } from "../../../core/http/api-client.service";
import { Observable, shareReplay } from "rxjs";
import { signal } from "@angular/core";

export interface SchoolDashboardAccess {
  school: { id: string; name: string; slug: string; status: string };
  role: string;
  userId: string;
  permissions: string[];
  enabledModules: string[];
  loadError?: boolean;
}

@Injectable({ providedIn: "root" })
export class SchoolDashboardService extends ApiClientService {
  protected readonly apiRoot = "/api/v1/school";
  private overviewRequest?: Observable<SchoolDashboardAccess>;
  private academicYearsRequest?: Observable<
    { id: string; name: string; isCurrent: boolean }[]
  >;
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
  private sessionScope = "";
  readonly scopeKey = signal("");
  readonly selectedAcademicYearId = signal("");

  setSessionScope(schoolId?: string, userId?: string): void {
    const nextScope = schoolId && userId ? `${schoolId}:${userId}` : "";
    if (this.sessionScope === nextScope) return;
    this.sessionScope = nextScope;
    this.scopeKey.set(nextScope);
    this.overviewRequest = undefined;
    this.academicYearsRequest = undefined;
    this.notificationsRequest = undefined;
    this.selectedAcademicYearId.set("");
  }

  refresh(): void {
    this.overviewRequest = undefined;
    this.academicYearsRequest = undefined;
    this.notificationsRequest = undefined;
    this.selectedAcademicYearId.set("");
    this.scopeKey.set(`${this.sessionScope}:${Date.now()}`);
  }

  dashboard(): Observable<SchoolDashboardAccess> {
    return (this.overviewRequest ??= this.get<SchoolDashboardAccess>(
      "/dashboard",
    ).pipe(shareReplay({ bufferSize: 1, refCount: false })));
  }

  academicYears(): Observable<
    { id: string; name: string; isCurrent: boolean }[]
  > {
    return (this.academicYearsRequest ??= this.get<
      { id: string; name: string; isCurrent: boolean }[]
    >("/academic-years").pipe(shareReplay({ bufferSize: 1, refCount: false })));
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

import { Injectable, inject } from "@angular/core";
import { Observable } from "rxjs";
import { ApiClientService } from "../../../../core/http/api-client.service";
import {
  AcademicYearRecord,
  SchoolDashboardService,
} from "../../services/school-dashboard.service";

export interface CreateAcademicYearRequest {
  name: string;
  startDate: string;
  endDate: string;
  isCurrent: boolean;
}

@Injectable({ providedIn: "root" })
export class AcademicYearService extends ApiClientService {
  protected readonly apiRoot = "/api/v1/school";
  private readonly dashboard = inject(SchoolDashboardService);

  getAcademicYears(): Observable<AcademicYearRecord[]> {
    return this.dashboard.academicYears();
  }

  createAcademicYear(
    request: CreateAcademicYearRequest,
  ): Observable<AcademicYearRecord> {
    return this.post<AcademicYearRecord>("/academic-years", request);
  }

  refreshAcademicYears(): Observable<AcademicYearRecord[]> {
    return this.dashboard.refreshAcademicYears();
  }
}

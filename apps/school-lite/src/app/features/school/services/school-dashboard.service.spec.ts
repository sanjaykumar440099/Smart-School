import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import {
  HttpTestingController,
  provideHttpClientTesting,
} from "@angular/common/http/testing";
import { SchoolDashboardService } from "./school-dashboard.service";
import { describe, it, expect } from "vitest";

describe("School academic year context", () => {
  it("preserves a selection on navigation refresh and rejects a late response from a previous school", () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(SchoolDashboardService);
    const http = TestBed.inject(HttpTestingController);
    const load = () => {
      service.academicYears().subscribe();
      return http.expectOne((req) => req.url.endsWith("/academic-years"));
    };
    service.setSessionScope("school-one", "operator");
    load().flush([{ id: "a", isCurrent: true }, { id: "b" }]);
    service.selectYear("b");
    service.refresh();
    expect(service.selectedAcademicYearId()).toBe("b");
    expect(service.academicYearsState()).toHaveLength(2);
    service.refreshAcademicYears().subscribe();
    const previous = http.expectOne((req) =>
      req.url.endsWith("/academic-years"),
    );
    service.setSessionScope("school-two", "operator");
    expect(service.academicYearsState()).toEqual([]);
    load().flush([{ id: "c", isCurrent: true }]);
    previous.flush([{ id: "a", isCurrent: true }]);
    expect(service.selectedAcademicYearId()).toBe("c");
    service.setSessionScope("school-one", "operator");
    load().flush([{ id: "a", isCurrent: true }, { id: "b" }]);
    expect(service.selectedAcademicYearId()).toBe("b");
    service.setSessionScope();
    http.verify();
  });
});

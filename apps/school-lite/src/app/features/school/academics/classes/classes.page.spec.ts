import { SessionService } from "../../../../core/auth/session.service";
import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import {
  provideHttpClientTesting,
  HttpTestingController,
} from "@angular/common/http/testing";
import { provideRouter } from "@angular/router";
import { provideTranslateService } from "@ngx-translate/core";
import { describe, expect, it } from "vitest";
import { ClassesPage } from "./classes.page";
import { SidebarService } from "../../../../core/navigation/sidebar.service";
import { SchoolDashboardService } from "../../services/school-dashboard.service";

const years = ["current", "next"].map((id) => ({
  id,
  name: id,
  startDate: "2097-04-01",
  endDate: "2098-03-31",
  isCurrent: id === "current",
}));
function setup() {
  TestBed.configureTestingModule({
    providers: [
      { provide: SessionService, useValue: { session: () => null } },
      provideHttpClient(),
      provideHttpClientTesting(),
      provideRouter([]),
      provideTranslateService(),
      {
        provide: SidebarService,
        useValue: { data: () => ({ permissions: [] }), can: () => false },
      },
    ],
  });
  const context = TestBed.inject(SchoolDashboardService);
  const http = TestBed.inject(HttpTestingController);
  context.setSessionScope("demo", "reader");
  return { context, http };
}
describe("Academic catalog", () => {
  it("cancels obsolete years, displays totals and hides writes for a reader", () => {
    const { context, http } = setup();
    const fixture = TestBed.createComponent(ClassesPage);
    http.expectOne("/api/v1/school/academic-years").flush(years);
    fixture.detectChanges();
    const previous = http.expectOne(
      "/api/v1/school/academic-years/current/classes",
    );
    context.selectYear("next");
    fixture.detectChanges();
    expect(previous.cancelled).toBe(true);
    http.expectOne("/api/v1/school/academic-years/next/classes").flush([
      {
        id: "g",
        name: "Class 1",
        archived: false,
        sections: [
          { name: "A", id: "a", students: 20, archived: false, teacher: "" },
        ],
      },
    ]);
    fixture.detectChanges();
    expect(fixture.componentInstance.stats()).toEqual([1, 1, 20, 1]);
    expect(
      fixture.nativeElement.querySelector("header button.primary"),
    ).toBeNull();
    context.setSessionScope();
    http.verify();
  });
  it("does not share a year preference across schools or accept missing years", () => {
    const { context } = setup();
    context.academicYearsState.set(years);
    context.selectYear("next");
    expect(context.preferredYear(years)).toBe("next");
    expect(context.preferredYear(years.slice(0, 1))).toBe("current");
    context.setSessionScope("other", "reader");
    expect(context.preferredYear(years)).toBe("current");
    context.setSessionScope("demo", "reader");
    expect(context.preferredYear(years)).toBe("next");
    context.setSessionScope();
  });
});

import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { provideHttpClient } from "@angular/common/http";
import {
  provideHttpClientTesting,
  HttpTestingController,
} from "@angular/common/http/testing";
import { provideTranslateService } from "@ngx-translate/core";
import { it, expect } from "vitest";
import { SubjectsPage } from "./subjects.page";
import { SidebarService } from "../../../../core/navigation/sidebar.service";
it("filters subject assignments by teacher name in the selected year", () => {
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      provideTranslateService(),
      provideHttpClient(),
      provideHttpClientTesting(),
      {
        provide: SidebarService,
        useValue: { data: () => ({ permissions: [] }) },
      },
    ],
  });
  const component = TestBed.createComponent(SubjectsPage).componentInstance;
  const http = TestBed.inject(HttpTestingController);
  http
    .expectOne("/api/v1/school/academic-years")
    .flush([{ id: "year", isCurrent: true }]);
  http.expectOne("/api/v1/school/subjects/catalog?year=year").flush([
    {
      name: "Science",
      code: "SCI",
      assignments: [
        {
          staffMember: { firstName: "Riya", lastName: "Roy" },
          section: { schoolClass: { name: "Class 1" }, name: "A" },
        },
      ],
    },
  ]);
  component.term.set("riya");
  expect(component.filtered()).toHaveLength(1);
  component.term.set("physics");
  expect(component.filtered()).toHaveLength(0);
  http.verify();
});

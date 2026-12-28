import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { Router } from "@angular/router";
import { SessionService } from "../auth/session.service";
import { SchoolDashboardService } from "../../features/school/services/school-dashboard.service";
import { SidebarService } from "./sidebar.service";
import { afterEach, vi } from "vitest";
import { describe, it, expect } from "vitest";
import { paths, icons } from "./registry";
describe("School navigation allowlists", () => {
  it("maps the approved tools to internal routes", () => {
    expect(paths.get("website.menus")).toBe("website/menus");
    expect(paths.get("academics.academic-years")).toBe(
      "academics/academic-years",
    );
    for (const path of paths.values())
      expect(path).toMatch(/^[a-z-]+(\/[a-z-]+)*$/);
  });
  it("does not accept unregistered URLs or unsafe markup", () => {
    expect(paths.has("https://example.org")).toBe(false);
    expect(icons.has("<svg>")).toBe(false);
  });
});

describe("Sidebar request reuse", () => {
  const url = "/api/v1/school-admin/navigation/sidebar";
  const payload = { version: "v1", tree: [], allowed: ["dashboard"], modules: [], permissions: [] };

  function setup() {
    const session = { schoolId: "one", userId: "admin", role: "SCHOOL_ADMIN" };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: SessionService, useValue: { session: () => session } },
        { provide: SchoolDashboardService, useValue: { refresh: vi.fn() } },
        { provide: Router, useValue: { url: "/school/dashboard" } },
      ],
    });
    return { nav: TestBed.inject(SidebarService), http: TestBed.inject(HttpTestingController), session };
  }

  afterEach(() => { vi.restoreAllMocks(); });

  it("lands on an authorized page and resets the destination on tenant change", async () => {
    const { nav, http, session } = setup();
    const first = nav.refresh();
    http.expectOne(url + "?version=").flush({ ...payload, allowed: ["website.dashboard"] });
    await first;
    expect(nav.landing()).toBe("/school/website/dashboard");
    expect(nav.can("/school/dashboard")).toBe(false);
    session.schoolId = "two";
    const second = nav.refresh();
    expect(nav.landing()).toBe("/school/access");
    http.expectOne(url + "?version=").flush(payload);
    await second;
    expect(nav.landing()).toBe("/school/dashboard");
    http.verify();
  });

  it("rechecks access on explicit retry even with a fresh cache", async () => {
    const { nav, http } = setup();
    const first = nav.refresh();
    http.expectOne(url + "?version=").flush(payload);
    await first;
    nav.denied.set(true);
    const retry = nav.retry();
    http.expectOne(url + "?version=v1").flush({ version: "v1" });
    await retry;
    expect(nav.denied()).toBe(false);
    http.verify();
  });

  it("shares in-flight requests and revalidates on demand after a minute", async () => {
    const clock = vi.spyOn(Date, "now").mockReturnValue(1000);
    const { nav, http } = setup();
    const calls = [nav.refresh(), nav.refresh()];
    http.expectOne(url + "?version=").flush(payload);
    await Promise.all(calls);
    clock.mockReturnValue(60999);
    await nav.check();
    http.expectNone(r => r.url === url);
    clock.mockReturnValue(61000);
    const next = nav.refresh();
    http.expectOne(url + "?version=v1").flush({ version: "v1" });
    await next;
    await nav.refresh();
    expect(nav.can("/school/dashboard")).toBe(true);
    http.verify();
  });

  it("drops cached permissions across schools and retries failures immediately", async () => {
    const { nav, http, session } = setup();
    const first = nav.refresh();
    http.expectOne(url + "?version=").flush(payload);
    await first;
    session.schoolId = "two";
    const second = nav.refresh();
    expect(nav.data()).toBeNull();
    http.expectOne(url + "?version=").flush({}, { status: 503, statusText: "Unavailable" });
    await second;
    expect(nav.error()).toBe(true);
    const retry = nav.refresh();
    http.expectOne(url + "?version=").flush(payload);
    await retry;
    expect(nav.error()).toBe(false);
    http.verify();
  });
});

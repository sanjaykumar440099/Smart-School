import {SidebarService} from '../../core/navigation/sidebar.service';
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { provideTranslateService, TranslateService } from "@ngx-translate/core";
import { signal } from "@angular/core";
import { of } from "rxjs";
import { describe, expect, it, vi } from "vitest";
import { SchoolShell } from "./school-shell.component";
import { SessionService } from "../../core/auth/session.service";
import { LanguageService } from "../../core/i18n/language.service";
import { SchoolDashboardService } from "../../features/school/services/school-dashboard.service";
import english from "../../../../public/assets/i18n/en.json";
import hindi from "../../../../public/assets/i18n/hi.json";

const dashboard = {
  school: {
    id: "school-1",
    name: "Test School",
    slug: "test-school",
    status: "ACTIVE",
  },
  role: "SCHOOL_ADMIN",
  userId: "user-1",
  enabledModules: ["dashboard", "admissions", "attendance", "communications"],
  permissions: [
    "school:dashboard:read",
    "school:students:read",
    "school:attendance:read",
    "school:communications:read",
  ],
};

describe("School Admin navigation", () => {
  function setup(tree?: import("../../core/navigation/models").NavNode[]) {
    localStorage.removeItem("school-nav:school-1:user-1:compact");
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
 {provide:SidebarService,useValue:{landing: () => "/school/dashboard",clear:vi.fn(),error:signal(false),denied:signal(false),data:signal({tree:tree ?? (['dashboard','students','attendance','communications'] as const).map(key=>({key,type:'ROUTE',route:key,label:english[key],hindi:hindi[key],children:[],icon:'grid'}))})}},
        provideTranslateService(),
        {
          provide: SessionService,
          useValue: {
            session: () => ({
              kind: "school",
              userId: "user-1",
              schoolId: "school-1",
              role: "SCHOOL_ADMIN",
            }),
            logout: vi.fn(),
          },
        },
        {
          provide: LanguageService,
          useValue: {
            initialize: vi.fn(),
            currentLanguage: () => "hi",
            setLanguage: vi.fn(),
          },
        },
        {
          provide: SchoolDashboardService,
          useValue: {
            dashboard: () => of(dashboard),
            academicYears: () =>
              of([{ id: "year-1", name: "2026-27", isCurrent: true }]),
            notifications: () => of({ unreadCount: 4 }),
            get: () => of({ items: [] }),
            selectedAcademicYearId: signal(""),
            setSessionScope: vi.fn(),
          },
        },
      ],
    });
    const translations = TestBed.inject(TranslateService);
    translations.setTranslation("en", english);
    translations.setTranslation("hi", hindi);
    translations.use("hi");
    const view = TestBed.createComponent(SchoolShell);
    view.detectChanges();
    return view;
  }

  it("starts compact, shows only enabled and permitted navigation, and retains accessible labels", () => {
    const view = setup();
    const root = view.nativeElement;
    expect(root.querySelector(".workspace").classList.contains("compact")).toBe(
      true,
    );
    expect(root.querySelector(".notification-count")?.textContent).toBe("4");
    expect(
      TestBed.inject(SchoolDashboardService).setSessionScope,
    ).toHaveBeenCalledWith("school-1", "user-1");
    expect(root.querySelector("nav a").getAttribute("aria-label")).toBe(
      hindi.dashboard,
    );
    expect(
      [...root.querySelectorAll("nav a")].map((item: HTMLAnchorElement) =>
        item.getAttribute("href"),
      ),
    ).toEqual([
      "/school/dashboard",
      "/school/students",
      "/school/attendance",
      "/school/communications",
    ]);
    const school = root.querySelector("header .brand");
    expect(school.textContent).toContain(view.componentInstance.brand.schoolName());
    expect(root.querySelector("header input[type=search]")).toBeTruthy();
    root.querySelector(".desktop-toggle").click();
    view.detectChanges();
    expect(root.querySelector("header .brand")).toBe(school);
    expect(root.querySelector("aside .brand, aside input")).toBeNull();
    expect(
      root.querySelector(".desktop-toggle").getAttribute("aria-expanded"),
    ).toBe("true");
    expect(root.querySelector(".workspace").classList.contains("compact")).toBe(
      false,
    );
  });

  it("moves only permitted administrative routes into the profile", () => {
    const node = (route: string) => ({
      key: route, route, label: route, hindi: "रिपोर्ट", type: "ROUTE",
      icon: "grid", children: [], expanded: false, color: "", badge: "",
    });
    const view = setup([

      node("dashboard"),
      { ...node("admin"), type: "SECTION_HEADER", route: "" },
      node("analytics"),
    ]);
    const root = view.nativeElement;
    root.querySelector(".identity").click();
    view.detectChanges();
    expect(root.querySelector("aside .section-title, aside .sign-out, aside [href='/school/analytics']")).toBeNull();
    expect(root.querySelector(".account-menu [href='/school/analytics']").textContent).toContain("रिपोर्ट");
    expect(root.querySelector(".account-menu [href='/school/settings']")).toBeNull();
    expect(root.querySelector(".account-menu button")).toBeTruthy();
  });

  it("searches only permitted modules and closes the mobile drawer", () => {
    const view = setup();
    view.componentInstance.query.set(hindi.students);
    expect(view.componentInstance.matches.map((link) => link[0])).toContain(
      "students",
    );
    view.nativeElement.querySelector(".mobile-toggle").click();
    view.detectChanges();
    expect(view.nativeElement.querySelector(".backdrop")).toBeTruthy();
    view.nativeElement.querySelector(".backdrop").click();
    expect(view.componentInstance.menuOpen()).toBe(false);
    expect(view.componentInstance.collapsed()).toBe(true);
  });
});

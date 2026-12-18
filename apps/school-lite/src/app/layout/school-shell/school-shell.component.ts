import { tools } from '../../features/website-management/models/editor';
import { LanguageService } from "../../core/i18n/language.service";
import { TranslatePipe, TranslateService } from "@ngx-translate/core";
import { Component, inject, signal } from "@angular/core";
import { TenantBrandingService } from "../../core/tenant/tenant-branding.service";
import {
  RouterOutlet,
  RouterLink,
  RouterLinkActive,
  Router,
} from "@angular/router";
import { SessionService } from "../../core/auth/session.service";
import { SchoolDashboardService } from "../../features/school/services/school-dashboard.service";
@Component({
  selector: "app-school-shell-component",
  imports: [TranslatePipe, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: "./school-shell.component.html",
  styleUrl: "./school-shell.component.scss",
})
export class SchoolShell {
  readonly language = inject(LanguageService);
  readonly brand = inject(TenantBrandingService);
  private readonly auth = inject(SessionService);
  private readonly router = inject(Router);
  readonly collapsed = signal(true);
  readonly profileOpen = signal(false);
  readonly query = signal("");
  private readonly translate = inject(TranslateService);
  readonly userName = signal("");
  readonly brandLogoFailed = signal(false);
  readonly userRole = signal("");
  readonly unreadCount = signal(0);
  isSchoolAdmin(){return this.auth.session()?.role==='SCHOOL_ADMIN'}
  readonly websiteTools=tools;
  readonly websiteOpen=signal(this.router.url.startsWith('/school/website/'));
  readonly timetableOpen=signal(false);
  readonly timetableLinks=['daily-routine','manage-periods','class-timetable','teacher-timetable','assign-teachers','teacher-availability','substitute-teachers','teacher-workload','reports'];
  canSchedule(){return this.auth.session()?.permissions?.includes('school:staff:manage')||this.permissions.has('school:staff:manage')}
  readonly academicsOpen = signal(false);
  readonly academicYears = signal<
    { id: string; name: string; isCurrent: boolean }[]
  >([]);
  enabledModules = new Set<string>();
  permissions = new Set<string>();
  userInitials(): string {
    const parts = this.userName().trim().split(/\s+/).filter(Boolean);
    return parts.length
      ? parts
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
          .toUpperCase()
      : "SA";
  }
  headerAcademicYearId(): string {
    const years = this.academicYears();
    return (
      this.api.selectedAcademicYearId() ||
      years.find((year) => year.isCurrent)?.id ||
      years[0]?.id ||
      ""
    );
  }

  get matches() {
    const query = this.query().trim().toLocaleLowerCase();
    return this.searchLinks().filter(
      ([path, label]) =>
        path.includes(query) ||
        this.translate.instant(label).toLocaleLowerCase().includes(query),
    );
  }

  focusLeft(element: HTMLElement, target: EventTarget | null): boolean {
    return !(target instanceof Node) || !element.contains(target);
  }

  clearMenus() {
    this.query.set("");
    this.profileOpen.set(false);
    this.menuOpen.set(false);
  }

  search(event: Event) {
    event.preventDefault();
    const first = this.matches[0];
    if (this.query().trim() && first) {
      this.clearMenus();
      void this.router.navigate(["/school", first[0]]);
    }
  }

  readonly menuOpen = signal(false);
  ngOnInit() {
    void this.language.initialize(this.auth.session()?.userId);
    const session = this.auth.session();
    this.api.setSessionScope(session?.schoolId, session?.userId);
    this.userRole.set(this.displayRole(session?.role ?? ""));
    if (session?.kind === "school") {
      if(session.permissions?.includes('school:staff:manage')&&!session.permissions.includes('school:dashboard:read')){this.permissions=new Set(session.permissions);this.enabledModules=new Set(['staff']);return}
      void this.api.dashboard().subscribe({
        next: (dashboard) => {
          this.enabledModules = new Set(dashboard.enabledModules);
          this.permissions = new Set(dashboard.permissions);
          this.userRole.set(this.displayRole(dashboard.role));
          if (
            this.permissions.has("school:students:read") &&
            this.enabledModules.has("admissions")
          ) {
            void this.api.academicYears().subscribe({
              next: (years) => {
                this.academicYears.set(years);
              },
              error: () => this.academicYears.set([]),
            });
          }
          if (this.permissions.has("school:members:read")) {
            void this.api
              .get<{
                items: {
                  user: { id: string; firstName: string; lastName: string };
                  role: { displayName: string };
                }[];
              }>("/members")
              .subscribe({
                next: (result) => {
                  const member = result.items.find(
                    (item) => item.user.id === dashboard.userId,
                  );
                  if (member) {
                    this.userName.set(
                      [member.user.firstName, member.user.lastName]
                        .filter(Boolean)
                        .join(" "),
                    );
                    this.userRole.set(this.displayRole(dashboard.role));
                  }
                },
                error: () => undefined,
              });
          }
          if (
            this.enabledModules.has("communications") &&
            this.permissions.has("school:communications:read")
          ) {
            void this.api
              .notifications()
              .subscribe({
                next: (result) => this.unreadCount.set(result.unreadCount),
                error: () => this.unreadCount.set(0),
              });
          }
        },
        error: () => {
          this.enabledModules = new Set(["dashboard"]);
          this.permissions.clear();
        },
      });
    }
  }
  toggleGroup(group: typeof this.academicsOpen) {
    if (this.collapsed() && !this.menuOpen()) {
      this.collapsed.set(false);
      group.set(true);
    } else {
      group.update((open) => !open);
    }
  }

  toggleMenu() {
    this.menuOpen.update((open) => !open);
  }

  readonly links = [
    ["dashboard", "dashboard", "house-door"],
    ["students", "students", "people"],
    ["staff", "teachers", "person-badge"],
    ["attendance", "attendance", "calendar-check"],
    ["fees", "fees", "wallet2"],
    ["billing", "billing", "credit-card-2-front"],
    ["examinations", "exams", "journal-check"],
    ["learning", "homework", "book"],
    ["analytics", "reports", "bar-chart"],
    ["communications", "notices", "megaphone"],
    ["transport", "transport", "bus-front"],
    ["library", "library", "bookshelf"],
    ["inventory", "inventory", "box"],
    ["settings", "settings", "gear"],
  ];
  readonly academicLink = ["academics/academic-years", "academic_years", "calendar3"];
  readonly moduleForPath: Record<string, string> = {
    dashboard: "dashboard",
    students: "admissions",
    staff: "staff",
    attendance: "attendance",
    fees: "fees",
    billing: "",
    examinations: "examinations",
    learning: "learning",
    analytics: "analytics",
    communications: "communications",
    transport: "transport",
    library: "library",
    inventory: "inventory",
    settings: "dashboard",
  };
  readonly permissionForPath: Record<string, string> = {
    dashboard: "school:dashboard:read",
    students: "school:students:read",
    staff: "school:staff:read",
    attendance: "school:attendance:read",
    fees: "school:fees:read",
    billing: "school:billing:read",
    examinations: "school:exams:read",
    learning: "school:learning:read",
    analytics: "school:analytics:read",
    communications: "school:communications:read",
    transport: "school:transport:manage",
    library: "school:library:read",
    inventory: "school:inventory:read",
    settings: "school:branding:read",
  };
  visibleLinks() {
    return this.links.filter(([path]) => {
      if (path === "settings")
        return (
          this.permissions.has("school:branding:read") ||
          this.permissions.has("school:members:read")
        );
      if (path === "billing") {
        return this.permissions.has("school:billing:read");
      }
      return (
        this.enabledModules.has(this.moduleForPath[path]) &&
        this.permissions.has(this.permissionForPath[path])
      );
    });
  }
  canViewAcademics(): boolean {
    return (
      this.enabledModules.has("admissions") &&
      this.permissions.has("school:students:read")
    );
  }
  isAcademicsActive(): boolean {
    return this.router.url.includes("/school/academics");
  }
  searchLinks(): string[][] {
    return this.canViewAcademics()
      ? [...this.visibleLinks(), this.academicLink]
      : this.visibleLinks();
  }
  displayRole(role: string): string {
    const labels: Record<string, string> = {
      SCHOOL_ADMIN: "school_admin",
      SCHOOL_FINANCE: "finance_administrator",
      TEACHER: "teacher",
      PARENT: "parent",
    };
    return labels[role] ?? role;
  }
  readonly api = inject(SchoolDashboardService);
  async logout() {
    await this.auth.logout();
    this.api.setSessionScope();
    await this.router.navigateByUrl("/login");
  }
}

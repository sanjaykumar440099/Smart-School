import {confirmAction} from '../../../../../web/src/app/core/feedback/admin-alerts';
import {TranslateService} from '@ngx-translate/core';
import { ThemePicker } from '../../../../../web/src/app/core/theme/theme-picker';
import { ProfileMenuComponent } from "../profile-menu/profile-menu.component";
import { preference } from "../../core/navigation/preferences";
import { SidebarService } from "../../core/navigation/sidebar.service";
import { MenuTreeComponent } from "../menu-tree/menu-tree.component";
import { computed, ViewEncapsulation } from "@angular/core";
import { paths } from "../../core/navigation/registry";
import type { NavNode } from "../../core/navigation/models";
import { LanguageService } from "../../core/i18n/language.service";
import { TranslatePipe } from "@ngx-translate/core";
import { Component, inject, signal, HostListener } from "@angular/core";
import { TenantBrandingService } from "../../core/tenant/tenant-branding.service";
import { RouterOutlet, RouterLink, Router } from "@angular/router";
import { SessionService } from "../../core/auth/session.service";
import { SchoolDashboardService } from "../../features/school/services/school-dashboard.service";
@Component({
  selector: "app-school-shell-component",
  encapsulation: ViewEncapsulation.None,
  imports: [ThemePicker, MenuTreeComponent, TranslatePipe, RouterOutlet, RouterLink, ProfileMenuComponent],
  templateUrl: "./school-shell.component.html",
  styleUrl: "./school-shell.component.scss",
})
export class SchoolShell {
  readonly language = inject(LanguageService);
  readonly brand = inject(TenantBrandingService);
  private readonly auth = inject(SessionService);
  private readonly router = inject(Router);
  readonly preferenceKey = ["school-nav", this.auth.session()?.schoolId, this.auth.session()?.userId].join(":");
  readonly collapsed = preference(this.preferenceKey + ":compact", true, (v): v is boolean => typeof v === "boolean");
  readonly profileOpen = signal(false);
  readonly query = signal("");
  readonly nav = inject(SidebarService);
  readonly navigation = computed(() => {
    const profile = new Map<string, NavNode>();
    const accountRoutes = new Set(["billing", "analytics", "settings"]);
    const sidebarItems = (nodes: NavNode[]): NavNode[] => {
      const items: NavNode[] = [];
      let heading: NavNode | undefined;
      for (const node of nodes) {
        if (node.type === "SECTION_HEADER") {
          heading = node;
          continue;
        }
        if (accountRoutes.has(node.route)) {
          if (!profile.has(node.route)) profile.set(node.route, node);
          continue;
        }
        const children = sidebarItems(node.children);
        if (node.type === "GROUP" && !children.length) continue;
        if (node.type === "DIVIDER") {
          if (!heading && items.length && items.at(-1)?.type !== "DIVIDER") items.push(node);
          continue;
        }
        if (heading) items.push(heading);
        heading = undefined;
        items.push({ ...node, children });
      }
      if (items.at(-1)?.type === "DIVIDER") items.pop();
      return items;
    };
    const sidebar = sidebarItems(this.nav.data()?.tree ?? []);
    return {
      sidebar,
      profile: Array.from(profile.values(), node => ({
        node, label: this.label(node), url: "/school/" + paths.get(node.route)
      })),
    };
  });
  readonly userName = signal("");
  readonly brandLogoFailed = signal(false);
  readonly userRole = signal("");
  readonly unreadCount = signal(0);
  private readonly fallbackYears = signal<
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
  private readonly tr=inject(TranslateService);
  academicYears(){ return this.api.academicYearsState?.() ?? this.fallbackYears(); }
  async switchYear(select:HTMLSelectElement){
    const id=select.value;
    select.value=this.headerAcademicYearId();
    if(document.querySelector('form.ng-dirty,dialog[open]') && !await confirmAction(this.tr.instant('catalog.unsaved')))return;
    this.api.selectYear(id);
    select.value=this.headerAcademicYearId();
    if(!/^\/school\/(dashboard|academics\/classes)([?#]|$)/.test(this.router.url))location.reload();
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
      ([path, label, , terms]) =>
        path.includes(query) || label.toLocaleLowerCase().includes(query) || terms.includes(query),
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
      void this.router.navigateByUrl("/school/" + first[0]);
    }
  }

  readonly menuOpen = signal(false);
  @HostListener("document:visibilitychange")
  onVisibility() {
    if (!document.hidden) void this.nav.check();
  }
  ngOnInit() {
    void this.language.initialize(this.auth.session()?.userId);
    const session = this.auth.session();
    this.api.setSessionScope(session?.schoolId, session?.userId);
    this.userRole.set(this.displayRole(session?.role ?? ""));
    if (session?.kind === "school") {
      if (
        this.nav.data()?.allowed &&
        !this.nav.data()?.allowed.includes("dashboard")
      ) {
        this.permissions = new Set(this.nav.data()?.permissions);
        this.enabledModules = new Set(this.nav.data()?.modules);
        return;
      }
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
                this.fallbackYears.set(years);
              },
              error: () => this.fallbackYears.set([]),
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
            void this.api.notifications().subscribe({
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
  ngOnDestroy() {
    this.nav.clear();
  }
  toggleMenu() {
    this.menuOpen.update((v) => !v);
  }
  label(m: NavNode) {
    return this.language.currentLanguage() === "hi" && m.hindi
      ? m.hindi
      : m.label;
  }
  searchLinks(items = this.nav.data()?.tree ?? [], parent = ""): string[][] {
    return items.flatMap((m) =>
      m.route
        ? [[paths.get(m.route) || "", this.label(m), m.icon, [parent,m.label,m.hindi].join(" ").toLowerCase()]]
        : this.searchLinks(m.children, [parent,m.label,m.hindi].join(" ")),
    );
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
    this.nav.clear();
    await this.auth.logout();
    this.api.setSessionScope();
    await this.router.navigateByUrl("/login");
  }
}

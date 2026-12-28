import { inject, Injectable, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import { SchoolDashboardService } from "../../features/school/services/school-dashboard.service";
import { Router } from "@angular/router";
import { SessionService } from "../auth/session.service";
import { paths, icons } from "./registry";
import type { NavNode } from "./models";
interface Sidebar {
  version: string;
  tree: NavNode[];
  allowed: string[];
  modules: string[];
  permissions: string[];
}
@Injectable({ providedIn: "root" })
export class SidebarService {
  private auth = inject(SessionService);
  private http = inject(HttpClient);
  private dashboard = inject(SchoolDashboardService);
  private router = inject(Router);
  private owner = "";
  private pending?: Promise<void>;
  private epoch = 0;
  private freshUntil = 0;
  private readonly freshnessMs = 60_000;
  data = signal<Sidebar | null>(null);
  error = signal(false);
  denied = signal(false);
  clear() {
    this.epoch++;
    this.freshUntil = 0;
    this.owner = "";
    this.data.set(null);
    this.pending = undefined;
    this.denied.set(false);
    this.error.set(false);
  }
  private scope() {
    const u = this.auth.session();
    return u?.schoolId && u.userId
      ? [u.schoolId, u.userId, u.role].join(":")
      : "";
  }
  async refresh() {
    const owner = this.scope();
    if (this.owner !== owner) this.clear();
    if (!owner) return;
    if (this.pending) return this.pending;
    if (this.data() && Date.now() < this.freshUntil) return;
    this.owner = owner;
    const epoch = this.epoch;
    const version = this.data()?.version || "";
    this.pending = firstValueFrom(
      this.http.get<Sidebar>("/api/v1/school-admin/navigation/sidebar", {
        params: { version },
      }),
    )
      .then((d) => {
        if (
          this.epoch !== epoch ||
          this.owner !== owner ||
          owner !== this.scope()
        )
          return;
        if (version && d.version !== version) this.dashboard.refresh();
        if (d.version !== version)
          this.data.set({ ...d, tree: this.clean(d.tree) });
        this.freshUntil = Date.now() + this.freshnessMs;
        this.error.set(false);
      })
      .catch(() => {
        if (this.epoch === epoch && this.owner === owner) {
          this.error.set(true);
          this.data.set(null);
        }
      })
      .finally(() => {
        if (this.epoch === epoch && this.owner === owner)
          this.pending = undefined;
      });
    return this.pending;
  }
  private clean(rows: NavNode[]): NavNode[] {
    return rows
      .filter((m) => m.type !== "ROUTE" || paths.has(m.route))
      .map((m) => ({
        ...m,
        icon: icons.has(m.icon) ? m.icon : "grid",
        children: this.clean(m.children),
      }))
      .filter((m) => m.type !== "GROUP" || m.children.length);
  }
  can(url: string) {
    const path = url
      .split(/[?#]/)[0]
      .replace(/^\/school\//, "")
      .replace(/\/$/, "");
    if (path === "access") return true;
    const keys = this.data()?.allowed || [];
    if (/^students\/[^/]+\/id-card$/.test(path))
      return keys.includes("students");
    return keys.some((k) => paths.get(k) === path);
  }
  landing() {
    if (this.can("/school/dashboard")) return "/school/dashboard";
    if (this.can("/school/timetable/daily-routine")) return "/school/timetable/daily-routine";
    const key = this.data()?.allowed.find((k) => paths.has(k));
    return "/school/" + (key ? paths.get(key) : "access");
  }
  async retry() {
    this.freshUntil = 0;
    await this.check();
  }
  async check() {
    await this.refresh();
    if (!this.router.url.startsWith("/school/") || !this.owner) return;
    if (
      !this.can(this.router.url) ||
      (this.router.url === "/school/access" &&
        this.landing() !== "/school/access")
    ) {
      this.denied.set(!this.error() && !this.can(this.router.url));
      await this.router.navigateByUrl(this.landing(), { replaceUrl: true });
    } else {
      this.denied.set(false);
    }
  }
}

export function canPerform(permission: string) {
  const nav = inject(SidebarService);
  return () => nav.data()?.permissions.includes(permission) ?? false;
}

import { inject, Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import type { Config, Preview } from '../models/navigation';
export interface Catalog extends Config {
  plans: { id: string; name: string }[];
  schools: {
    id: string;
    name: string;
    slug: string;
    subscription: { planId: string; status: string } | null;
    modules: { moduleCode: string; enabled: boolean }[];
  }[];
  roles: { id: string; schoolId: string; code: string; displayName: string }[];
  modules: string[];
  permissions: string[];
  icons: string[];
  routes: { key: string; path: string; module: string; permission: string; admin: boolean }[];
}
@Injectable({ providedIn: 'root' })
export class NavigationService {
  private http = inject(HttpClient);
  private root = '/api/v1/platform/navigation/';
  enableModule(school: string, code: string) {
    return firstValueFrom(this.http.patch(
      '/api/v1/platform/schools/' + encodeURIComponent(school) + '/modules/' + encodeURIComponent(code),
      { enabled: true, grantAdminMenus: true },
    ));
  }
  load() {
    return firstValueFrom(this.http.get<Catalog>(this.root + 'menus'));
  }
  save(draft: Config, reason: string) {
    return firstValueFrom(
      this.http.put<Config>(this.root + 'menus/reorder', {
        revision: draft.revision,
        draft,
        reason,
      }),
    );
  }
  preview(draft: Config, school: string, role: string, plan: string) {
    return firstValueFrom(
      this.http.post<Preview>(this.root + 'preview', { draft, school, role, plan }),
    );
  }
  history() {
    return firstValueFrom(
      this.http.get<
        { revision: number; actor: string; action: string; reason: string; createdAt: string }[]
      >(this.root + 'audit-logs'),
    );
  }
  snapshot(rev: number) {
    return firstValueFrom(this.http.get<{ snapshot: Config }[]>(this.root + 'audit-logs/' + rev));
  }
}

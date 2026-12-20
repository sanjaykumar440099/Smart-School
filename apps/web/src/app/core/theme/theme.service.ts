import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { DestroyRef, Injector, Injectable, Signal, computed, effect, inject, signal, untracked } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';

export type Mode = 'LIGHT' | 'DARK' | 'SYSTEM';
type Preference = Mode | 'DEFAULT';
interface Policy { mode: Mode; preference: Preference; locked: boolean }
interface Account { kind: string; accessToken: string; schoolId?: string }
export function resolveTheme(p: Policy, dark: boolean) {
  const mode = p.locked || p.preference === 'DEFAULT' ? p.mode : p.preference;
  return mode === 'SYSTEM' ? (dark ? 'dark' : 'light') : mode.toLowerCase();
}

@Injectable({providedIn:'root'})
export class ThemeService {
  private doc = inject(DOCUMENT);
  private http = inject(HttpClient);
  private destroy = inject(DestroyRef);
  private router = inject(Router);
  private system = this.doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
  private dark = signal(this.system?.matches ?? false);
  private ready = signal(false);
  private defaults: Policy = {mode:'SYSTEM', preference:'DEFAULT', locked:false};
  readonly policy = signal(this.defaults);
  readonly effective = computed(() => resolveTheme(this.policy(),this.dark()));
  readonly choice = computed(() => this.policy().locked ? 'DEFAULT' : this.policy().preference);
  readonly saving = signal(false);
  readonly school = signal(false);
  readonly hindi = signal(false);
  private key = '';
  private url = '';
  private request?: Subscription;
  private admin = signal(false);

  constructor() {
    const update = () => this.dark.set(this.system?.matches ?? false);
    this.system?.addEventListener('change',update);
    const sync = (event: StorageEvent) => {
      if (event.key === this.key && !this.saving()) this.load();
    };
    const refresh = () => { if (!this.doc.hidden && this.school() && this.admin()) this.load(); };
    const timer = setInterval(refresh, 30000);
    this.doc.addEventListener('visibilitychange',refresh);
    this.doc.defaultView?.addEventListener('storage',sync);
    this.destroy.onDestroy(() => {
      clearInterval(timer);
      this.system?.removeEventListener('change',update);
      this.doc.removeEventListener('visibilitychange',refresh);
      this.doc.defaultView?.removeEventListener('storage',sync);
      this.request?.unsubscribe();
    });
    const route = () => this.admin.set(/^\/(platform|school|login)(\/|$)/.test(this.doc.location.pathname) && !this.doc.location.pathname.startsWith('/school/portal'));
    route();
    this.router.events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (event instanceof NavigationEnd) route();
    });
    effect(() => {
      if (!this.ready()) return;
      const root = this.doc.documentElement;
      if (this.admin()) {
        root.dataset['erp'] = '';
        root.dataset['theme'] = this.effective();
        root.style.colorScheme = this.effective();
        try { sessionStorage.setItem('erp-paint',this.effective()); } catch { /* optional */ }
      } else {
        delete root.dataset['erp'];
        // The public site owns its appearance independently of the ERP policy.
        delete root.dataset['theme'];
        root.style.removeProperty('color-scheme');
      }
    });
  }

  start(session: Signal<Account | null | undefined>, language: Signal<string> | (()=>string), school: boolean, mode: Mode, locked: boolean) {
    this.school.set(school);
    this.defaults = {mode,locked,preference:'DEFAULT'};
    effect(() => this.hindi.set(language() === 'hi'), {injector:this.injector});
    effect(() => {
      const user = session();
      untracked(() => {
        this.request?.unsubscribe();
        this.saving.set(false);
        this.url = '';
        this.key = 'erp-guest:' + (school ? 'school' : 'platform');
        if (user) {
          try {
            const id = JSON.parse(atob(user.accessToken.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).sub;
            if (typeof id === 'string') {
              this.key = 'erp:' + (user.schoolId ?? user.kind) + ':' + id;
              this.url = '/api/v1/preferences/' + user.kind + '/theme';
            }
          } catch { /* invalid sessions are handled by the authentication guard */ }
        }
        this.load();
        this.ready.set(true);
      });
    }, {injector:this.injector});
  }

  private injector = inject(Injector);
  private cache(p: Policy) {
    if (this.school() && this.url) this.defaults = {...p,preference:"DEFAULT"};
    this.policy.set(p);
    try { localStorage.setItem(this.key,JSON.stringify(p)); } catch { /* storage is optional */ }
  }
  private load() {
    if (this.saving()) return;
    let p = this.defaults;
    try {
      const cached = JSON.parse(localStorage.getItem(this.key) ?? 'null');
      if (cached && ['LIGHT','DARK','SYSTEM','DEFAULT'].includes(cached.preference)) {
        p = {...this.defaults, preference:cached.preference};
      }
    } catch { /* use the server default */ }
    this.policy.set(p);
    if (!this.url) return;
    this.request?.unsubscribe();
    this.request = this.http.get<Policy>(this.url).subscribe({
      next: value => this.cache(value), error: () => { /* keep last known policy offline */ }
    });
  }
  setTheme(preference:Preference) {
    const prior = this.policy();
    if (prior.locked || this.saving()) return;
    const next = {...prior,preference};
    if (!this.url) return this.cache(next);
    this.request?.unsubscribe();
    this.saving.set(true);
    this.policy.set(next);
    this.request = this.http.patch<Policy>(this.url,{preference}).subscribe({
      next: p => {this.cache(p);this.saving.set(false);},
      error: () => {this.policy.set(prior);this.saving.set(false);}
    });
  }
}

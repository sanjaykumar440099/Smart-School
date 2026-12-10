import { DOCUMENT, ViewportScroller } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { IsActiveMatchOptions, NavigationEnd, Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';

import { PlatformNavigationState } from './platform-navigation-state';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

const SIDEBAR_KEY = 'smart-school.platform-sidebar-collapsed';

@Component({
  selector: 'app-platform-shell',
  imports: [RouterLink, RouterLinkActive, RouterOutlet],
  providers: [PlatformNavigationState],
  templateUrl: './platform-shell.html',
  styleUrl: './platform-shell.scss',
})
export class PlatformShell {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly viewport = inject(ViewportScroller);
  private readonly sessions = inject(SessionService);

  private readonly navigation = inject(PlatformNavigationState);
  readonly search = this.navigation.search;
  readonly alertCount = computed(() => this.navigation.overview()?.failedProvisioning ?? 0);
  readonly schoolCount = computed(() => this.navigation.overview()?.totalSchools ?? null);
  readonly collapsed = signal(this.readPreference());
  readonly menuOpen = signal(false);
  readonly activeOptions: IsActiveMatchOptions = {
    paths: 'exact', queryParams: 'ignored', fragment: 'exact', matrixParams: 'ignored',
  };
  readonly links = [
    { label: 'Dashboard', icon: 'bi-grid-1x2-fill', path: '/platform/dashboard' },
    { label: 'Schools', icon: 'bi-buildings-fill', path: '/platform/schools' },
    { label: 'Register school', icon: 'bi-building-add', path: '/platform/schools/register' },
    { label: 'Plans & revenue', icon: 'bi-cash-coin', path: '/platform/billing' },
    { label: 'Platform health', icon: 'bi-activity', path: '/platform/health' },
    { label: 'Financial reports', icon: 'bi-receipt', path: '/platform/finance' },
    { label: 'Platform users', icon: 'bi-people', path: '/platform/users' },
    { label: 'Audit history', icon: 'bi-clock-history', path: '/platform/audit' },
    { label: 'Settings', icon: 'bi-sliders', path: '/platform/settings' },
    { label: 'Subscriptions', icon: 'bi-pie-chart-fill', path: '/platform/dashboard', fragment: 'platform-subscriptions' },
  ];

  constructor() {
    void this.navigation.refresh().catch(() => undefined);
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.menuOpen.set(false));
  }

  toggleRail(): void {
    this.collapsed.update(value => !value);
    try {
      this.document.defaultView?.localStorage.setItem(SIDEBAR_KEY, String(this.collapsed()));
    } catch {
      // The current layout also works without browser storage.
    }
  }

  private readPreference(): boolean {
    try {
      return this.document.defaultView?.localStorage.getItem(SIDEBAR_KEY) === 'true';
    } catch {
      return false;
    }
  }

  closeMenu(toggle: HTMLButtonElement): void {
    this.menuOpen.set(false);
    toggle.focus();
  }

  findSchools(event: SubmitEvent): void {
    event.preventDefault();
    this.menuOpen.set(false);
    const target = this.router.createUrlTree(['/platform/schools'], {
      queryParams: { search: this.search().trim() || null },
    });
    if (this.router.serializeUrl(target) === this.router.url) {
      this.viewport.scrollToPosition([0, 0]);
    } else {
      void this.router.navigateByUrl(target);
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/platform/login', { replaceUrl: true });
  }
}

import { LanguageService } from '../../core/i18n/language.service';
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
  readonly lang=inject(LanguageService);
  readonly profileOpen=signal(false);
  readonly links = [
    {label:'Dashboard',hi:'डैशबोर्ड',icon:'bi-house-door-fill',path:'/platform/dashboard'},
    {label:'Schools',hi:'विद्यालय',icon:'bi-bank',path:'/platform/schools'},
    {label:'Users & Roles',hi:'उपयोगकर्ता और भूमिकाएँ',icon:'bi-people',path:'/platform/users'},
    {label:'Subscription Plans',hi:'सदस्यता योजनाएँ',icon:'bi-stack',path:'/platform/billing'},
    {label:'Payments',hi:'भुगतान',icon:'bi-credit-card',path:'/platform/finance'},
    {label:'Revenue & Reports',hi:'आय और रिपोर्ट',icon:'bi-bar-chart',path:'/platform/dashboard',fragment:'platform-reports'},
    {label:'GPS & Transport',hi:'जीपीएस और परिवहन',icon:'bi-bus-front',path:'/platform/transport'},
    {label:'Notifications',hi:'सूचनाएँ',icon:'bi-bell',path:'/platform/notifications'},
    {label:'Support',hi:'सहायता',icon:'bi-headset',path:'/platform/support'},
    {label:'System Monitoring',hi:'सिस्टम निगरानी',icon:'bi-activity',path:'/platform/health'},
    {label:'Audit Logs',hi:'ऑडिट लॉग',icon:'bi-journal-text',path:'/platform/audit'},
    {label:'Settings',hi:'सेटिंग्स',icon:'bi-gear',path:'/platform/settings'},
  ];

  constructor() {
    void this.navigation.refresh().catch(() => undefined);
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => { this.menuOpen.set(false); this.profileOpen.set(false); });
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
    const target = this.router.createUrlTree(['/platform/search'], {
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

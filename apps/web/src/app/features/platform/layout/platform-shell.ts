import { ThemePicker } from '../../../core/theme/theme-picker';
import { LanguageService } from '../../../core/i18n/language.service';
import { ViewportScroller } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { IsActiveMatchOptions, NavigationEnd, Router, RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { SessionService } from '../../../core/auth/session.service';

import { PlatformNavigationStateService } from '../services/platform-navigation-state.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

@Component({
  selector: 'app-platform-shell',
  imports: [ThemePicker, RouterLink, RouterLinkActive, RouterOutlet],
  providers: [PlatformNavigationStateService],
  templateUrl: './platform-shell.html',
  styleUrl: './platform-shell.scss',
})
export class PlatformShell {
  private readonly router = inject(Router);
  private readonly viewport = inject(ViewportScroller);
  private readonly sessions = inject(SessionService);

  private readonly navigation = inject(PlatformNavigationStateService);
  readonly search = this.navigation.search;
  readonly alertCount = computed(() => this.navigation.overview()?.failedProvisioning ?? 0);
  readonly schoolCount = computed(() => this.navigation.overview()?.totalSchools ?? null);
  readonly collapsed = signal(true);
  readonly menuOpen = signal(false);
  readonly activeOptions: IsActiveMatchOptions = {
    paths: 'exact', queryParams: 'ignored', fragment: 'exact', matrixParams: 'ignored',
  };
  readonly nestedOptions: IsActiveMatchOptions = { ...this.activeOptions, paths: 'subset' };
  readonly lang=inject(LanguageService);
  readonly profileOpen = signal(false);
  readonly accountName = computed(() => this.role() === 'SUPER_ADMIN' ? 'Super Admin' :
    this.role() === 'PLATFORM_SUPPORT' ? 'Support' : 'Billing');
  readonly initials = computed(() => this.role() === 'SUPER_ADMIN' ? 'SA' :
    this.role() === 'PLATFORM_SUPPORT' ? 'SP' : 'BL');

  closeProfile(trigger: HTMLButtonElement): void {
    if (!this.profileOpen()) return;
    this.profileOpen.set(false);
    trigger.focus();
  }

  closeOutside(container: HTMLElement, target: EventTarget | null): void {
    if (!this.profileOpen()) return;
    if (!(target instanceof Node) || !container.contains(target)) this.profileOpen.set(false);
  }
  private readonly allLinks = [
    {label:'Dashboard',hi:'डैशबोर्ड',icon:'bi-house-door-fill',path:'/platform/dashboard'},
    {label:'Navigation Management',hi:'नेविगेशन प्रबंधन',icon:'bi-diagram-3',path:'/platform/navigation'},
    {label:'Website Builder',hi:'वेबसाइट निर्माता',icon:'bi-window-stack',path:'/platform/website-builder'},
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
  ];

  readonly role = this.sessions.platformRole;
  readonly home = this.sessions.platformHome;
  get links() {
    const role = this.role();
    return this.allLinks.filter(link => role === 'SUPER_ADMIN' || (role === 'PLATFORM_SUPPORT' ? ['/platform/support', '/platform/notifications'] : ['/platform/billing', '/platform/finance']).includes(link.path));
  }

  constructor() {
    if (this.role() === 'SUPER_ADMIN') void this.navigation.refresh().catch(() => undefined);
    this.router.events.pipe(filter(event => event instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => { this.menuOpen.set(false); this.profileOpen.set(false); });
  }

  toggleRail(): void {
    this.collapsed.update(value => !value);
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
    this.profileOpen.set(false);
    await this.sessions.logout();
    await this.router.navigateByUrl('/platform/login', { replaceUrl: true });
  }
}

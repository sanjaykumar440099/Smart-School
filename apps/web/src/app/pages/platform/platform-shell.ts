import { DOCUMENT, ViewportScroller } from '@angular/common';
import { Component, inject, input, model, signal } from '@angular/core';
import { IsActiveMatchOptions, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';

const SIDEBAR_KEY = 'smart-school.platform-sidebar-collapsed';

@Component({
  selector: 'app-platform-shell',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './platform-shell.html',
  styleUrl: './platform-shell.scss',
})
export class PlatformShell {
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly viewport = inject(ViewportScroller);
  private readonly sessions = inject(SessionService);

  readonly search = model('');
  readonly alertCount = input(0);
  readonly schoolCount = input<number | null>(null);
  readonly collapsed = signal(this.readPreference());
  readonly menuOpen = signal(false);
  readonly activeOptions: IsActiveMatchOptions = {
    paths: 'exact', queryParams: 'ignored', fragment: 'exact', matrixParams: 'ignored',
  };
  readonly links = [
    { label: 'Dashboard', icon: 'bi-grid-1x2-fill', path: '/platform/dashboard' },
    { label: 'Schools', icon: 'bi-buildings-fill', path: '/platform/dashboard', fragment: 'platform-schools' },
    { label: 'Register school', icon: 'bi-building-add', path: '/platform/schools/register' },
    { label: 'Plans & revenue', icon: 'bi-cash-coin', path: '/platform/billing' },
    { label: 'Platform health', icon: 'bi-activity', path: '/platform/dashboard', fragment: 'platform-health' },
    { label: 'Subscriptions', icon: 'bi-pie-chart-fill', path: '/platform/dashboard', fragment: 'platform-subscriptions' },
  ];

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
    const target = this.router.createUrlTree(['/platform/dashboard'], {
      queryParams: { search: this.search().trim() || null },
      fragment: 'platform-schools',
    });
    if (this.router.serializeUrl(target) === this.router.url) {
      this.viewport.scrollToAnchor('platform-schools');
    } else {
      void this.router.navigateByUrl(target);
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/platform/login', { replaceUrl: true });
  }
}

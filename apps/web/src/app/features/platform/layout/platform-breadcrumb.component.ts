import { Component, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

interface BreadcrumbItem {
  label: string;
  url?: string;
}

@Component({
  selector: 'app-platform-breadcrumb',
  imports: [RouterLink],
  templateUrl: './platform-breadcrumb.component.html',
  styleUrl: './platform-breadcrumb.component.scss',
})
export class PlatformBreadcrumbComponent {
  private readonly router = inject(Router);
  readonly items = signal<BreadcrumbItem[]>(this.createItems());

  constructor() {
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe(() => this.items.set(this.createItems()));
  }

  private createItems(): BreadcrumbItem[] {
    const path = this.router.url.split(/[?#]/, 1)[0].replace(/^\/platform\/?/, '');
    const [section, detail] = path.split('/');
    const items: BreadcrumbItem[] = [];

    if (section === 'dashboard' || !section) return [{ label: 'Dashboard' }];
    items.push({ label: 'Dashboard', url: '/platform/dashboard' });

    const sectionLabels: Record<string, string> = {
      schools: 'Schools',
      users: 'Users & roles',
      billing: 'Plans & revenue',
      finance: 'Payments',
      health: 'System monitoring',
      audit: 'Audit logs',
      settings: 'Settings',
      transport: 'GPS & transport',
      parents: 'Parent subscriptions',
      notifications: 'Notifications',
      support: 'Support',
      search: 'Search results',
    };
    const label = sectionLabels[section] ?? 'Platform';
    const sectionUrl = `/platform/${section}`;

    if (section === 'schools' && detail === 'register') {
      items.push({ label, url: sectionUrl }, { label: 'Register school' });
    } else if (section === 'schools' && detail) {
      items.push({ label, url: sectionUrl }, { label: 'School workspace' });
    } else if (section === 'finance' && detail === 'ledger') {
      items.push({ label, url: sectionUrl }, { label: 'Collections & refunds' });
    } else if (section === 'finance' && detail === 'subscription-invoices') {
      items.push({ label, url: sectionUrl }, { label: 'Invoices & receipts' });
    } else {
      items.push({ label });
    }

    return items;
  }
}

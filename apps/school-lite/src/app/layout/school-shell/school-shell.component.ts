import { LanguageService } from '../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { Component, inject, signal } from '@angular/core';
import { TenantBrandingService } from '../../core/tenant/tenant-branding.service';
import { RouterOutlet, RouterLink, RouterLinkActive, Router } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';
@Component({
  selector: 'app-school-shell-component',
  imports: [TranslatePipe, RouterOutlet, RouterLink, RouterLinkActive],
  templateUrl: './school-shell.component.html',
  styleUrl: './school-shell.component.scss',
})
export class SchoolShell {
  readonly language = inject(LanguageService);
  readonly brand = inject(TenantBrandingService);
  private readonly auth = inject(SessionService);
  private readonly router = inject(Router);
  readonly menuOpen = signal(false);
  ngOnInit() { void this.language.initialize(this.auth.session()?.userId); }
  toggleMenu() { this.menuOpen.update(open => !open); }

  readonly links = [
    ['dashboard','dashboard','house-door'], ['students','students','people'], ['staff','teachers','person-badge'],
    ['attendance','attendance','calendar-check'], ['fees','fees','wallet2'], ['examinations','exams','journal-check'],
    ['learning','homework','book'], ['analytics','reports','bar-chart'], ['communications','notices','megaphone'],
    ['transport','transport','bus-front'], ['library','library','bookshelf'], ['inventory','inventory','box'],
    ['billing','billing','receipt'], ['settings','settings','gear'],
  ];
  async logout() { await this.auth.logout(); await this.router.navigateByUrl('/login'); }

}

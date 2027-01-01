import { SidebarService } from '../../../core/navigation/sidebar.service';
import { ThemePicker } from '../../../../../../web/src/app/core/theme/theme-picker';
import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SessionService } from '../../../core/auth/session.service';

@Component({
  selector: 'app-school-login-page',
  imports: [ThemePicker, TranslatePipe, FormsModule, RouterLink],
  templateUrl: './school-login.page.html',
  styleUrl: './school-login.page.scss',
})
export class SchoolLoginPage {
  readonly brand = inject(TenantBrandingService);
  readonly language = inject(LanguageService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly navigation = inject(SidebarService);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  email = '';
  passwordVisible = false;
  password = '';
  error = '';
  busy = false;

  ngOnInit() { void this.language.initialize(); }

  async submit(): Promise<void> {
    if(this.busy || !this.email.trim() || !this.password) return;
    this.passwordVisible = false;
    this.busy = true;
    this.error = '';
    try {
      await this.sessions.loginSchool(this.email, this.password);
      const role = this.sessions.session()?.role;
      if (!role||['PARENT','TEACHER'].includes(role)) {
        await this.sessions.logout();
        this.error = 'this_workspace_requires_a_school_administrator_account';
        return;
      }
      this.navigation.clear();
      await this.navigation.refresh();
      await this.router.navigateByUrl(this.navigation.landing(), { replaceUrl: true });
    } catch (error) {
      this.error = error instanceof HttpErrorResponse && error.error?.code === 'TENANT_DOMAIN_NOT_FOUND'
        ? 'open_the_login_page_on_the_verified_domain_for_your_school_to_sign_in'
        : 'sign_in_failed_check_your_credentials_and_school_domain';
    } finally {
      this.busy = false;
      this.changes.markForCheck();
    }
  }
}

import { MobileTenantService } from '../core/services/mobile-tenant.service';
import { TenantConfigService } from '../../../../web/src/app/core/tenant/tenant-config.service';
import { TranslatePipe } from '@ngx-translate/core';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonInput, IonItem, IonLabel, IonNote, IonSpinner } from '@ionic/angular';
import { SessionService } from '../../../../web/src/app/core/auth/session.service';
import { TenantBrandingService } from '../../../../web/src/app/core/tenant/tenant-branding.service';

@Component({
  selector: 'mobile-login-page',
  imports: [
    TranslatePipe,
    FormsModule,
    IonButton,
    IonContent,
    IonInput,
    IonItem,
    IonLabel,
    IonNote,
    IonSpinner,
  ],
  templateUrl: './login.page.html',
  styleUrl: './login.page.scss',
})
export class MobileLoginPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  readonly tenant = inject(MobileTenantService);
  private config = inject(TenantConfigService);
  domain = '';
  changing = false;
  showPasswords = false;
  newPassword = '';
  confirm = '';

  get passwordIssue(): string {
    const length = Array.from(this.newPassword).length;
    if (!this.newPassword.trim() || length < 8 || length > 128) return 'length';
    if (this.newPassword === this.password) return 'different';
    if (!this.confirm) return 'again';
    return this.confirm === this.newPassword ? '' : 'mismatch';
  }

  reset(): void {
    this.changing = false;
    this.showPasswords = false;
    this.password = this.newPassword = this.confirm = this.error = '';
  }
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  readonly branding = inject(TenantBrandingService);
  email = '';
  password = '';
  error = '';
  busy = false;

  ngOnInit(): void {
    const dashboard = this.dashboardForSession();
    if (dashboard) void this.router.navigateByUrl(dashboard, { replaceUrl: true });
  }

  private dashboardForSession(): string | null {
    const session = this.sessions.session();
    if (session?.kind !== 'school') return null;
    if (session.role === 'DRIVER' || session.role === 'HELPER') return '/bus';
    if (session.role === 'PARENT') return '/parent';
    if (session.role === 'TEACHER') return '/teacher';
    return null;
  }

  async submit(): Promise<void> {
    if (this.busy || (this.changing && this.passwordIssue)) return;
    this.busy = true;
    this.error = '';
    try {
      if (this.tenant.native && !this.tenant.host()) {
        if (!(await this.tenant.select(this.domain, this.config))) this.error = 'unknownSchool';
        return;
      }
      await this.sessions.loginSchool(
        this.email.trim(),
        this.password,
        this.changing ? this.newPassword : undefined,
      );
      this.reset();
      const dashboard = this.dashboardForSession();
      if (dashboard) {
        await this.router.navigateByUrl(dashboard, { replaceUrl: true });
      } else {
        await this.sessions.logout();
        this.error = 'roleError';
      }
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.error?.code === 'PASSWORD_CHANGE_REQUIRED') {
        this.changing = true;
        return;
      }
      this.reset();
      this.error = 'loginError';
    } finally {
      this.busy = false;
      this.changes.markForCheck();
    }
  }
}

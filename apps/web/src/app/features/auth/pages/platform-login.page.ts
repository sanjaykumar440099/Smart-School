import { ThemePicker } from '../../../core/theme/theme-picker';
import { DOCUMENT } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

const REMEMBERED_PLATFORM_EMAIL_KEY = 'smart-school.platform-login.email';

@Component({
  selector: 'app-platform-login-page',
  imports: [ThemePicker, FormsModule, RouterLink],
  templateUrl: './platform-login.page.html',
  styleUrl: './platform-login.page.scss',
})
export class PlatformLoginPage implements OnInit {
  private readonly sessions = inject(SessionService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  email = '';
  password = '';
  error = '';
  busy = false;
  showPassword = false;
  rememberEmail = false;
  showRecoveryHelp = false;
  private lastLoginError: unknown;

  ngOnInit(): void {
    try {
      const rememberedEmail = this.document.defaultView?.localStorage.getItem(REMEMBERED_PLATFORM_EMAIL_KEY);
      if (rememberedEmail) {
        this.email = rememberedEmail;
        this.rememberEmail = true;
      }
    } catch {
      this.rememberEmail = false;
    }
  }

  async submit(): Promise<void> {
    this.busy = true;
    this.error = '';
    this.lastLoginError = undefined;
    try {
      await this.sessions.loginPlatform(this.email.trim(), this.password);
    } catch (error: unknown) {
      this.lastLoginError = error;
      this.error = this.loginErrorMessage();
      this.busy = false;
      this.changes.markForCheck();
      return;
    }

    this.persistEmailPreference();
    try {
      const navigated = await this.router.navigateByUrl(this.sessions.platformHome(), { replaceUrl: true });
      if (!navigated || !this.router.url.startsWith(this.sessions.platformHome())) {
        this.error = 'Sign-in succeeded, but the dashboard route was blocked. Reload the page and try again.';
      }
    } catch {
      this.error = 'Sign-in succeeded, but the dashboard could not be opened. Reload the page and try again.';
    } finally {
      this.busy = false;
      this.changes.markForCheck();
    }
  }

  private loginErrorMessage(): string {
    if (this.lastLoginError instanceof TimeoutError) {
      return 'The sign-in request timed out. Check that the Smart School API is running, then try again.';
    }
    if (this.lastLoginError instanceof HttpErrorResponse && this.lastLoginError.status === 0) {
      return 'Could not reach the Smart School API. Check that the API server is running, then try again.';
    }
    if (this.lastLoginError instanceof HttpErrorResponse && this.lastLoginError.status >= 500) {
      return 'The Smart School API could not complete sign-in. Please try again shortly.';
    }
    return 'Sign in failed. Check your email and password.';
  }

  private persistEmailPreference(): void {
    try {
      const storage = this.document.defaultView?.localStorage;
      if (this.rememberEmail) storage?.setItem(REMEMBERED_PLATFORM_EMAIL_KEY, this.email.trim());
      else storage?.removeItem(REMEMBERED_PLATFORM_EMAIL_KEY);
    } catch {
      // Authentication still succeeds if browser storage is unavailable.
    }
  }
}

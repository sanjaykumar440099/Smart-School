import { ThemePicker } from '../../../core/theme/theme-picker';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SessionService } from '../../../core/auth/session.service';

@Component({
  selector: 'app-school-login-page',
  imports: [ThemePicker, FormsModule, RouterLink],
  templateUrl: './school-login.page.html',
  styleUrl: './school-login.page.scss',
})
export class SchoolLoginPage {
  private readonly changes = inject(ChangeDetectorRef);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  email = '';
  password = '';
  error = '';
  busy = false;

  async submit(): Promise<void> {
    this.busy = true;
    this.error = '';
    try {
      await this.sessions.loginSchool(this.email, this.password);
      const role = this.sessions.session()?.role;
      if (role === 'TEACHER') {
        await this.sessions.logout();
        this.error = 'Teacher accounts sign in through the Smart School mobile app.';
        return;
      }
      await this.router.navigateByUrl(role === 'PARENT' ? '/school/portal' : '/school/dashboard');
    } catch {
      this.error = 'Sign in failed. Check your credentials and school domain.';
    } finally {
      this.busy = false;
      this.changes.markForCheck();
    }
  }
}

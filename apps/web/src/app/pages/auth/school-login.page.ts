import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';

@Component({
  selector: 'app-school-login-page',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="auth-page">
      <form class="auth-card" (ngSubmit)="submit()">
        <a class="auth-brand" routerLink="/">Smart School</a>
        <p class="auth-eyebrow">School portal</p>
        <h1>Sign in to your school</h1>
        <p class="auth-intro">Your school is resolved from the verified domain in your address bar.</p>
        <label for="school-email">Email</label>
        <input id="school-email" class="form-control" name="email" type="email" autocomplete="username" required [(ngModel)]="email" />
        <label for="school-password">Password</label>
        <input id="school-password" class="form-control" name="password" type="password" autocomplete="current-password" required [(ngModel)]="password" />
        @if (error) { <p class="auth-error" role="alert">{{ error }}</p> }
        <button class="btn btn-primary w-100" type="submit" [disabled]="busy">
          {{ busy ? 'Signing in…' : 'Sign in' }}
        </button>
        <a class="auth-secondary-link" routerLink="/platform/login">Platform administrator sign in</a>
      </form>
    </main>
  `,
  styles: [`
    .auth-page { min-height: 100%; display:grid; place-items:center; padding:2rem 1rem; background:var(--ss-background); color:var(--ss-ink); }
    .auth-card { width:min(100%, 28rem); padding:2.25rem; border:1px solid rgba(100,116,139,.18); border-radius:1.25rem; background:var(--ss-header); box-shadow:0 1.5rem 4rem rgba(15,23,42,.1); }
    .auth-brand { color:var(--ss-primary); font-weight:800; text-decoration:none; }
    .auth-eyebrow { margin:2rem 0 .5rem; color:var(--ss-secondary); font-size:.75rem; font-weight:800; letter-spacing:.12em; text-transform:uppercase; }
    h1 { font-size:1.8rem; font-weight:800; }
    .auth-intro { color:var(--ss-muted); line-height:1.6; }
    label { display:block; margin:1rem 0 .4rem; font-weight:650; }
    .form-control { padding:.75rem .85rem; }
    .btn { margin-top:1.5rem; padding:.8rem; background:var(--ss-primary); border-color:var(--ss-primary); }
    .auth-error { margin:1rem 0 0; color:#b42318; }
    .auth-secondary-link { display:block; margin-top:1.25rem; color:var(--ss-muted); text-align:center; }
  `],
})
export class SchoolLoginPage {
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
    }
  }
}

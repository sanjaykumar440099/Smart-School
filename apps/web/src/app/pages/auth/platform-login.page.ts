import { DOCUMENT } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

const REMEMBERED_PLATFORM_EMAIL_KEY = 'smart-school.platform-login.email';

@Component({
  selector: 'app-platform-login-page',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="auth-page">
      <section class="auth-stage" aria-label="Smart School Super Admin sign in">
        <img class="hero-campus" src="/assets/images/super-admin-campus-reference.png" alt="Students arriving at a school campus" />
        <div class="hero-scrim" aria-hidden="true"></div>
        <header class="hero-header">
          <a class="hero-brand" routerLink="/" aria-label="Smart School home">
            <span class="brand-symbol" aria-hidden="true"><i class="bi bi-book-half"></i><i class="bi bi-stars brand-sparkle"></i></span>
            <span><strong>Smart <em>School</em></strong><small>Manage &#183; Connect &#183; Grow</small></span>
          </a>
          <p class="hero-tagline">A Complete School Management Solution<small>for a Smarter Tomorrow</small></p>
        </header>
        <section class="hero-benefits" aria-label="Smart School benefits">
          <div><span><i class="bi bi-check-lg" aria-hidden="true"></i></span><strong>Streamline school operations</strong></div>
          <div><span><i class="bi bi-check-lg" aria-hidden="true"></i></span><strong>Engage parents and teachers</strong></div>
          <div><span><i class="bi bi-check-lg" aria-hidden="true"></i></span><strong>Grow with digital education</strong></div>
        </section>

        <section class="login-card" aria-labelledby="platform-login-title">
          <div class="login-ribbon"><i class="bi bi-shield-check" aria-hidden="true"></i><h2 id="platform-login-title">Super Admin Login</h2></div>
          <div class="login-card-body row g-0">
            <aside class="welcome-panel col-12 col-md-5">
              <div class="security-art" aria-hidden="true"><span class="security-halo"></span><i class="bi bi-shield-lock-fill security-shield"></i><i class="bi bi-person-fill security-person person-one"></i><i class="bi bi-person-fill security-person person-two"></i><i class="bi bi-gear-fill security-gear"></i></div>
              <h1>Welcome back!</h1>
              <p>Sign in to manage all schools and users on Smart School.</p>
            </aside>
            <div class="login-form-panel col-12 col-md-7">
              <form (ngSubmit)="submit()" aria-label="Super Admin credentials">
                <label class="input-label" for="platform-email">Email address</label>
                <div class="input-wrap"><i class="bi bi-envelope" aria-hidden="true"></i><input id="platform-email" name="email" type="email" autocomplete="username" required [(ngModel)]="email" placeholder="Enter your email address" /></div>
                <label class="input-label" for="platform-password">Password</label>
                <div class="input-wrap"><i class="bi bi-lock" aria-hidden="true"></i><input id="platform-password" name="password" [type]="showPassword ? 'text' : 'password'" autocomplete="current-password" required [(ngModel)]="password" placeholder="Enter your password" /><button class="password-toggle" type="button" (click)="showPassword = !showPassword" [attr.aria-label]="showPassword ? 'Hide password' : 'Show password'" [attr.aria-pressed]="showPassword"><i class="bi" [class.bi-eye]="!showPassword" [class.bi-eye-slash]="showPassword" aria-hidden="true"></i></button></div>
                @if (error) { <p class="auth-error" role="alert">{{ error }}</p> }
                <div class="form-options"><label class="remember-option"><input type="checkbox" name="rememberEmail" [(ngModel)]="rememberEmail" /><span>Remember me</span></label><button class="recovery-link" type="button" (click)="showRecoveryHelp = !showRecoveryHelp">Forgot password?</button></div>
                @if (showRecoveryHelp) { <p class="recovery-hint" role="status">Super Admin access is managed by your platform owner. Contact them to reset your password.</p> }
                <button class="login-button" type="submit" [disabled]="busy"><i class="bi bi-send-fill" aria-hidden="true"></i>{{ busy ? 'Signing in&#8230;' : 'Login' }}</button>
              </form>
              <div class="login-divider"><span></span><small>OR</small><span></span></div>
              <a class="school-login-link" routerLink="/login"><i class="bi bi-house-door" aria-hidden="true"></i> School administrator sign in</a>
              <p class="secure-note"><i class="bi bi-shield-lock-fill" aria-hidden="true"></i> Secure access for authorized administrators</p>
            </div>
          </div>
          <footer class="login-footer">&#169; 2026 Smart School <span>&#183;</span> All rights reserved</footer>
        </section>
      </section>
    </main>
  `,
  styles: [`
    :host { display:block; min-height:100vh; font-family:Poppins,system-ui,sans-serif; }
    .auth-page { min-height:100vh; background:#eaf1fc; color:#112c5b; }
    .auth-stage { min-height:720px; height:100vh; max-height:1080px; position:relative; overflow:hidden; isolation:isolate; background:radial-gradient(ellipse at 98% 8%,#d2eae6,transparent 42%),linear-gradient(112deg,#e3eff6 45%,#ecf1f8 63%,#faf9ff); }
    .hero-campus { position:absolute; z-index:-2; inset:0 auto 0 0; width:58%; height:100%; object-fit:cover; object-position:center 47%; }
    .hero-scrim { position:absolute; z-index:-1; inset:0; background:linear-gradient(90deg,#0b2e6214 0%,#143c7200 50%,#f8faff00 62%),linear-gradient(0deg,#0a2b5d2c 0%,transparent 48%); pointer-events:none; }
    .hero-header { position:absolute; z-index:2; top:1.4rem; left:clamp(1.3rem,4.6vw,4.5rem); right:clamp(1.3rem,4vw,4rem); display:flex; align-items:flex-start; justify-content:space-between; gap:1.5rem; }
    .hero-brand { display:inline-flex; align-items:center; gap:.8rem; color:#123c83; text-decoration:none; }
    .brand-symbol { width:3.5rem; height:3.35rem; position:relative; display:grid; place-items:center; color:#12498f; }
    .brand-symbol>.bi-book-half { font-size:3.25rem; line-height:1; filter:drop-shadow(0 3px 5px #173f811c); }
    .brand-sparkle { position:absolute; top:-.25rem; left:1.55rem; color:#f49a18; font-size:1.05rem; }
    .hero-brand strong { display:block; color:#123e89; font-size:1.65rem; font-weight:750; letter-spacing:-.06em; line-height:1.05; }
    .hero-brand em { color:#f29419; font-style:normal; }
    .hero-brand small { display:block; margin-top:.24rem; color:#17345f; font-size:.76rem; font-weight:650; letter-spacing:.01em; }
    .hero-tagline { margin:.45rem 0 0; color:#102c5c; font-size:.8rem; font-weight:800; text-align:right; }
    .hero-tagline small { display:block; margin-top:.16rem; font-size:.76rem; font-weight:500; }
    .hero-benefits { position:absolute; z-index:2; bottom:11%; left:clamp(1.3rem,3vw,3rem); display:grid; gap:.1rem; padding:.72rem 1rem; border:1px solid #ffffff32; border-radius:.85rem; background:linear-gradient(115deg,#102543ed,#154857df); box-shadow:0 13px 35px #06234740; color:#fff; backdrop-filter:blur(9px); }
    .hero-benefits>div { display:flex; align-items:center; gap:.55rem; min-height:1.9rem; }
    .hero-benefits>div>span { width:1.22rem; height:1.22rem; flex:0 0 1.22rem; display:grid; place-items:center; border-radius:50%; background:#fff; color:#13a56d; }
    .hero-benefits>div>span>.bi { font-size:.75rem; }
    .hero-benefits strong { font-size:0.88rem; font-weight:650; }
    .login-card { width:min(42vw,650px); min-width:560px; position:absolute; z-index:3; top:50%; right:3.4vw; transform:translateY(-46%); padding:3.35rem 1rem .65rem; border:1px solid #dbe6f7; border-radius:1rem; background:linear-gradient(135deg,#fff 45%,#f0f7f9f7); box-shadow:0 24px 70px #102f5c32,0 3px 12px #102f5c12; backdrop-filter:blur(18px); }
    .login-ribbon { min-width:14rem; position:absolute; top:-.05rem; left:50%; display:flex; align-items:center; justify-content:center; gap:.5rem; transform:translateX(-50%); padding:.6rem 1.2rem; border-radius:0 0 .9rem .9rem; background:linear-gradient(110deg,#203b64,#176e72); color:#fff; box-shadow:0 7px 16px #125fc538; }
    .login-ribbon>.bi { font-size:.95rem; }
    .login-ribbon h2 { margin:0; color:#fff; font-size:.86rem; font-weight:800; }
    .login-card-body { min-height:13rem; align-items:stretch; }
    .welcome-panel { display:flex; flex-direction:column; align-items:center; justify-content:center; padding:.25rem .85rem; border-right:1px solid #dce5f1; text-align:center; }
    .security-art { width:5.2rem; height:5rem; position:relative; display:grid; place-items:center; margin:0 auto .3rem; color:#146bd5; }
    .security-halo { position:absolute; inset:.35rem .3rem .15rem; border-radius:50%; background:radial-gradient(circle,#d7eaff 0%,#eff6ff 63%,#f7faff 100%); }
    .security-shield { position:relative; z-index:1; font-size:3.1rem; filter:drop-shadow(0 5px 6px #1763c33b); }
    .security-art .security-person { position:absolute; z-index:2; bottom:.2rem; color:#e99a36; font-size:1.15rem; }
    .person-one { left:.15rem; }
    .person-two { right:.12rem; color:#2686c7!important; }
    .security-gear { position:absolute; z-index:2; top:.75rem; right:.5rem; color:#2878d2; font-size:.75rem; }
    .welcome-panel h1 { margin:.28rem 0 .3rem; color:#102c5f; font-size:1.13rem; font-weight:850; letter-spacing:-.035em; }
    .welcome-panel p { max-width:12rem; margin:0; color:#536887; font-size:0.79rem; line-height:1.5; }
    .login-form-panel { min-width:0; padding:.12rem .65rem .1rem 1rem; }
    .login-form-panel form { display:grid; gap:.26rem; }
    .input-label { margin:.1rem 0 0; color:#283f68; font-size:0.74rem; font-weight:700; }
    .input-wrap { min-width:0; min-height:2.4rem; display:flex; align-items:center; gap:.55rem; padding:0 .62rem; border:1px solid #ccd9eb; border-radius:.5rem; background:#fff; transition:border-color .15s,box-shadow .15s; }
    .input-wrap:focus-within { border-color:#448ce1; box-shadow:0 0 0 3px #3b82f61a; }
    .input-wrap>.bi { width:1rem; flex:0 0 1rem; color:#1d3c70; font-size:.88rem; text-align:center; }
    .input-wrap input { width:100%; min-width:0; min-height:2.25rem; border:0; outline:0; background:transparent; color:#253d64; font:inherit; font-size:0.78rem; }
    .input-wrap input:-webkit-autofill,.input-wrap input:-webkit-autofill:hover,.input-wrap input:-webkit-autofill:focus { -webkit-text-fill-color:#253d64; box-shadow:0 0 0 1000px #fff inset; transition:background-color 9999s ease-out; }
    .input-wrap input::placeholder { color:#8494ad; }
    .password-toggle { width:1.75rem; height:1.75rem; flex:0 0 1.75rem; display:grid; place-items:center; border:0; border-radius:.4rem; background:transparent; color:#1d3c70; cursor:pointer; }
    .password-toggle:hover { background:#edf4ff; }
    .password-toggle .bi { font-size:.82rem; }
    .form-options { display:flex; align-items:center; justify-content:space-between; gap:.5rem; margin:.12rem 0 .16rem; }
    .remember-option { display:flex; align-items:center; gap:.32rem; color:#304768; font-size:0.69rem; white-space:nowrap; cursor:pointer; }
    .remember-option input { width:.82rem; height:.82rem; margin:0; accent-color:#176bd0; }
    .recovery-link { padding:0; border:0; background:transparent; color:#126bd1; font:inherit; font-size:0.69rem; font-weight:600; cursor:pointer; }
    .recovery-link:hover { text-decoration:underline; }
    .recovery-hint { margin:.05rem 0 .2rem; padding:.4rem; border-radius:.45rem; background:#f2f7ff; color:#62748e; font-size:0.65rem; line-height:1.4; }
    .login-button { min-height:2.45rem; display:flex; align-items:center; justify-content:center; gap:.42rem; margin-top:.1rem; border:0; border-radius:.52rem; background:linear-gradient(100deg,#155ec6,#0c83e9); color:#fff; font:inherit; font-size:0.87rem; font-weight:800; box-shadow:0 7px 16px #216dd233; cursor:pointer; transition:transform .15s,box-shadow .15s; }
    .login-button:hover:not(:disabled) { transform:translateY(-1px); box-shadow:0 10px 20px #216dd23d; }
    .login-button:disabled { opacity:.65; cursor:wait; }
    .login-button>.bi { font-size:.75rem; }
    .auth-error { margin:.1rem 0; color:#b53d37; font-size:0.69rem; line-height:1.4; }
    .login-divider { display:flex; align-items:center; gap:.55rem; margin:.48rem 0 .35rem; color:#8e9bb0; }
    .login-divider span { height:1px; flex:1; background:#e5eaf2; }
    .login-divider small { font-size:0.65rem; }
    .school-login-link { min-height:2.15rem; display:flex; align-items:center; justify-content:center; gap:.38rem; border:1px solid #dce5f1; border-radius:.48rem; color:#31547e; text-decoration:none; font-size:0.69rem; font-weight:700; }
    .school-login-link:hover { border-color:#a8c5eb; background:#f7faff; }
    .school-login-link>.bi { color:#2d76d2; font-size:.78rem; }
    .secure-note { display:flex; align-items:center; justify-content:center; gap:.28rem; margin:.42rem 0 0; color:#7889a2; font-size:0.65rem; text-align:center; }
    .secure-note>.bi { color:#28a477; font-size:0.82rem; }
    .login-footer { margin-top:.48rem; padding-top:.4rem; border-top:1px solid #edf1f7; color:#8190a6; font-size:0.65rem; text-align:center; }
    .login-footer span { padding:0 .2rem; color:#b6c1d0; }
    @media(max-width:900px) { .hero-campus { width:100%; opacity:.2; } .hero-scrim { background:linear-gradient(90deg,#eef5ff48,#f8faffb8); } }
    @media(max-width:1100px) and (min-width:901px) { .login-card { width:min(56vw,620px); min-width:0; right:1.6rem; } .hero-benefits { bottom:8%; left:1.5rem; } .hero-tagline { max-width:16rem; } }
    @media(max-width:900px) { .auth-stage { height:auto; min-height:100vh; max-height:none; display:flex; flex-direction:column; align-items:center; justify-content:center; gap:.8rem; padding:7rem 0 1.5rem; } .hero-header { top:1rem; left:1rem; right:1rem; } .hero-brand strong { font-size:1.4rem; } .brand-symbol { width:2.8rem; height:2.7rem; } .brand-symbol>.bi-book-half { font-size:2.6rem; } .brand-sparkle { left:1.25rem; font-size:.8rem; } .hero-tagline { max-width:14rem; font-size:0.86rem; } .hero-tagline small { font-size:0.82rem; } .hero-benefits { position:relative; inset:auto; width:min(calc(100% - 2rem),38rem); margin:0 auto; } .login-card { width:min(calc(100% - 2rem),640px); min-width:0; position:relative; top:auto; right:auto; transform:none; margin:0 auto; } }
    @media(max-width:700px) { .auth-stage { min-height:100vh; padding:6rem 0 1.1rem; gap:.5rem; } .hero-header { align-items:center; } .hero-tagline,.hero-benefits { display:none; } .hero-brand strong { font-size:1.28rem; } .hero-brand small { font-size:0.77rem; } .login-card { width:calc(100% - 1.1rem); padding:3.1rem .75rem .55rem; border-radius:.85rem; } .login-card-body { min-height:0; } .welcome-panel { min-height:7.2rem; display:grid; grid-template-columns:3.4rem 1fr; justify-items:start; align-content:center; column-gap:.5rem; padding:.45rem .5rem .6rem; border-right:0; border-bottom:1px solid #e2eaf4; text-align:left; } .security-art { width:3.2rem; height:3rem; grid-row:span 2; margin:0; } .security-shield { font-size:2rem; } .security-art .security-person { font-size:.72rem; } .security-gear { top:.35rem; right:.2rem; font-size:0.69rem; } .welcome-panel h1 { align-self:end; margin:.05rem 0 .15rem; font-size:.9rem; } .welcome-panel p { max-width:none; font-size:0.69rem; } .login-form-panel { padding:.65rem .15rem .1rem; } .input-label { font-size:0.73rem; } .input-wrap { min-height:2.55rem; } .input-wrap input { min-height:2.4rem; font-size:0.77rem; } .login-button { min-height:2.65rem; } .school-login-link { min-height:2.4rem; } }
    @media(max-width:380px) { .hero-brand { gap:.5rem; } .hero-brand strong { font-size:1.12rem; } .login-card { width:calc(100% - .65rem); } .login-form-panel { padding-right:.05rem; padding-left:.05rem; } .form-options { gap:.25rem; } .remember-option,.recovery-link { font-size:0.65rem; } }
    @media(prefers-reduced-motion:reduce) { *,*::before,*::after { scroll-behavior:auto!important; transition:none!important; } }
  `],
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
      const navigated = await this.router.navigateByUrl('/platform/dashboard', { replaceUrl: true });
      if (!navigated || !this.router.url.startsWith('/platform/dashboard')) {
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

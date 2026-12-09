import { DOCUMENT } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { SessionService } from '../../core/auth/session.service';

const REMEMBERED_PLATFORM_EMAIL_KEY = 'smart-school.platform-login.email';

@Component({
  selector: 'app-platform-login-page',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="auth-page">
      <section class="auth-shell row g-0" aria-label="Smart School Super Admin sign in">
        <div class="hero-panel col-12 col-lg-7 col-xl-8">
          <div class="hero-wash"></div>
          <a class="hero-brand" routerLink="/" aria-label="Smart School home">
            <span class="brand-symbol" aria-hidden="true"><i class="bi bi-book-half"></i><i class="bi bi-stars brand-sparkle"></i></span>
            <span><strong>Smart <em>School</em></strong><small>Manage &#183; Connect &#183; Grow</small></span>
          </a>
          <div class="hero-copy">
            <p class="hero-kicker"><span></span> THE SCHOOL NETWORK, REIMAGINED</p>
            <h1>Empowering schools<br />for a brighter future.</h1>
            <p class="hero-description">A complete school management platform for a smarter tomorrow.</p>
          </div>
          <div class="hero-features" aria-label="Platform features">
            <div><i class="bi bi-buildings-fill feature-glyph" aria-hidden="true"></i><small>Multi-school<br />management</small></div>
            <div><i class="bi bi-graph-up-arrow feature-glyph" aria-hidden="true"></i><small>Powerful<br />insights</small></div>
            <div><i class="bi bi-shield-check feature-glyph" aria-hidden="true"></i><small>Secure &amp;<br />reliable</small></div>
            <div><i class="bi bi-globe2 feature-glyph" aria-hidden="true"></i><small>Multi-language<br />support</small></div>
          </div>
          <img class="hero-campus" src="/assets/images/super-admin-campus-reference.png" alt="Students walking toward their school campus" />
        </div>

        <section class="login-panel col-12 col-lg-5 col-xl-4">
          <div class="login-card">
            <div class="login-emblem" aria-hidden="true"><i class="bi bi-person-gear"></i></div>
            <p class="login-kicker">PLATFORM ADMINISTRATION</p>
            <h2>Super Admin Login</h2>
            <p class="login-subtitle">Access your Smart School platform</p>

            <form (ngSubmit)="submit()">
              <label class="input-label" for="platform-email">Email address</label>
              <div class="input-wrap"><i class="bi bi-envelope" aria-hidden="true"></i><input id="platform-email" name="email" type="email" autocomplete="username" required [(ngModel)]="email" placeholder="Enter your email address" /></div>
              <label class="input-label" for="platform-password">Password</label>
              <div class="input-wrap"><i class="bi bi-lock" aria-hidden="true"></i><input id="platform-password" name="password" [type]="showPassword ? 'text' : 'password'" autocomplete="current-password" required [(ngModel)]="password" placeholder="Enter your password" /><button class="password-toggle" type="button" (click)="showPassword = !showPassword" [attr.aria-label]="showPassword ? 'Hide password' : 'Show password'" [attr.aria-pressed]="showPassword"><i class="bi" [class.bi-eye]="!showPassword" [class.bi-eye-slash]="showPassword" aria-hidden="true"></i></button></div>
              @if (error) { <p class="auth-error" role="alert">{{ error }}</p> }
              <div class="form-options"><label class="remember-option"><input type="checkbox" name="rememberEmail" [(ngModel)]="rememberEmail" /><span>Remember email</span></label><button class="recovery-link" type="button" (click)="showRecoveryHelp = !showRecoveryHelp">Forgot password?</button></div>
              @if (showRecoveryHelp) { <p class="recovery-hint" role="status">Super Admin access is managed by your platform owner. Contact them to reset your password.</p> }
              <button class="login-button" type="submit" [disabled]="busy"><i class="bi bi-box-arrow-in-right" aria-hidden="true"></i>{{ busy ? 'Signing in&#8230;' : 'Login' }}</button>
            </form>

            <div class="login-divider"><span></span><small>OR</small><span></span></div>
            <a class="school-login-link" routerLink="/login"><i class="bi bi-house-door" aria-hidden="true"></i> School administrator sign in</a>
            <p class="secure-note"><i class="bi bi-shield-lock-fill" aria-hidden="true"></i> Secure access for authorized platform administrators</p>
          </div>
          <footer>&#169; 2026 Smart School <span>&#183;</span> Platform operations</footer>
        </section>
      </section>
    </main>
  `,
  styles: [`
    :host { display:block; min-height:100vh; }
    .auth-page { min-height:100vh; display:grid; place-items:center; padding:clamp(.6rem,2vw,1.5rem); background:radial-gradient(circle at 8% 8%,#d8e7ff 0,transparent 34%),#eef3fc; color:#14274d; }
    .auth-shell { width:min(100%,1560px); min-height:min(880px,calc(100vh - 2.2rem)); overflow:hidden; border:1px solid #d6dfef; border-radius:1.35rem; background:#fff; box-shadow:0 18px 55px #203a641c; }
    .hero-panel { min-height:620px; position:relative; overflow:hidden; isolation:isolate; padding:clamp(1.6rem,5vw,4rem); background:linear-gradient(135deg,#eaf3ff 0%,#d7e9ff 45%,#acd2ff 100%); }
    .hero-wash { position:absolute; z-index:-1; inset:0; background:radial-gradient(ellipse at 13% 42%,#ffffffd9 0%,#ffffff7a 31%,transparent 64%),linear-gradient(115deg,transparent 45%,#61a6f544 100%); }
    .hero-brand { position:relative; z-index:2; display:inline-flex; align-items:center; gap:.85rem; color:#163568; text-decoration:none; }
    .brand-symbol { position:relative; width:3.65rem; height:3.35rem; display:grid; place-items:center; color:#1763c0; }
    .brand-symbol>.bi-book-half { font-size:3rem; line-height:1; }
    .brand-symbol .brand-sparkle { position:absolute; top:-.12rem; right:.22rem; color:#f19a22; font-size:1rem; }
    .hero-brand strong { display:block; color:#153b7b; font-size:1.42rem; font-weight:850; letter-spacing:-.055em; }
    .hero-brand em { color:#eb8c1b; font-style:normal; }
    .hero-brand small { display:block; margin-top:.08rem; color:#344b6e; font-size:.72rem; font-weight:650; letter-spacing:.01em; }
    .hero-copy { position:relative; z-index:2; max-width:31rem; margin-top:clamp(2.3rem,7vh,5.5rem); }
    .hero-kicker { display:flex; align-items:center; gap:.45rem; margin:0 0 .85rem; color:#5378b1; font-size:.62rem; font-weight:850; letter-spacing:.15em; }
    .hero-kicker span { width:.42rem; height:.42rem; border-radius:50%; background:#f6a324; box-shadow:0 0 0 4px #f6a32422; }
    .hero-copy h1 { margin:0; color:#112d62; font-size:clamp(2.1rem,4.2vw,3.75rem); font-weight:850; line-height:1.08; letter-spacing:-.055em; }
    .hero-description { max-width:24rem; margin:1rem 0 0; color:#385174; font-size:clamp(.9rem,1.5vw,1.13rem); line-height:1.55; }
    .hero-features { position:absolute; z-index:2; left:clamp(1.6rem,5vw,4rem); bottom:clamp(2.2rem,6vw,4rem); display:grid; grid-template-columns:repeat(4,minmax(4rem,1fr)); gap:0; }
    .hero-features>div { min-width:4.2rem; display:grid; justify-items:center; gap:.4rem; padding:0 .65rem; border-right:1px solid #4787c62e; color:#193c72; text-align:center; }
    .hero-features>div:last-child { border-right:0; }
    .feature-glyph { width:1.6rem; height:1.6rem; display:grid; place-items:center; color:#1878d4; font-size:1.25rem; }
    .hero-features>div:nth-child(3) .feature-glyph { color:#0e9ba6; }
    .hero-features small { font-size:.61rem; font-weight:650; line-height:1.35; }
    .hero-campus { position:absolute; z-index:1; right:-.8rem; bottom:0; width:min(74%,56rem); height:76%; object-fit:cover; object-position:center bottom; -webkit-mask-image:linear-gradient(90deg,transparent 0%,#000 38%); mask-image:linear-gradient(90deg,transparent 0%,#000 38%); }
    .login-panel { min-width:0; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:clamp(1.5rem,4vw,3.5rem); background:linear-gradient(155deg,#fff 0%,#fff 66%,#f7f9ff 100%); }
    .login-card { width:min(100%,25rem); margin:auto 0; }
    .login-emblem { width:4.15rem; height:4.15rem; display:grid; place-items:center; margin:0 auto 1.05rem; border:7px solid #edf4ff; border-radius:50%; background:linear-gradient(145deg,#dceaff,#b5d2ff); color:#206bd0; box-shadow:0 5px 16px #306cc31b; }
    .login-emblem>.bi { font-size:2rem; line-height:1; }
    .login-kicker { margin:0 0 .32rem; color:#5380bd; font-size:.59rem; font-weight:850; letter-spacing:.16em; text-align:center; }
    .login-card h2 { margin:0; color:#102b5e; font-size:1.65rem; font-weight:850; letter-spacing:-.045em; text-align:center; }
    .login-subtitle { margin:.32rem 0 1.5rem; color:#607393; font-size:.8rem; text-align:center; }
    form { display:grid; gap:.42rem; }
    .input-label { margin:.35rem 0 0; color:#334c74; font-size:.68rem; font-weight:700; }
    .input-wrap { min-width:0; min-height:2.85rem; display:flex; align-items:center; gap:.7rem; padding:0 .8rem; border:1px solid #dce5f1; border-radius:.62rem; background:#fff; box-shadow:0 2px 6px #213c6410; transition:border-color .15s,box-shadow .15s; }
    .input-wrap:focus-within { border-color:#6a9ce2; box-shadow:0 0 0 3px #3b82f61c; }
    .input-wrap>.bi { width:1.15rem; flex:0 0 1.15rem; color:#294b7e; font-size:1rem; text-align:center; }
    .input-wrap input { width:100%; min-width:0; min-height:2.7rem; border:0; outline:0; background:transparent; color:#253d64; font:inherit; font-size:.75rem; }
    .input-wrap input::placeholder { color:#96a4ba; }
    .password-toggle { flex:0 0 auto; padding:.28rem .38rem; border:0; border-radius:.35rem; background:transparent; color:#3371c1; font:inherit; font-size:.58rem; font-weight:750; cursor:pointer; }
    .password-toggle:hover { background:#edf4ff; }
    .form-options { display:flex; align-items:flex-start; justify-content:space-between; gap:.7rem; margin:.5rem 0 .2rem; }
    .remember-option { display:flex; align-items:center; gap:.38rem; color:#344b70; font-size:.63rem; white-space:nowrap; cursor:pointer; }
    .remember-option input { width:.9rem; height:.9rem; margin:0; accent-color:#1f70d3; }
    .recovery-hint { max-width:12rem; color:#8795aa; font-size:.57rem; text-align:right; }
    .recovery-link { padding:0; border:0; background:transparent; color:#176fd3; font:inherit; font-size:.62rem; cursor:pointer; }
    .recovery-link:hover { text-decoration:underline; }
    .login-button { min-height:2.75rem; display:flex; align-items:center; justify-content:center; gap:.45rem; margin-top:.25rem; border:0; border-radius:.62rem; background:linear-gradient(100deg,#1767c8,#2379de); color:#fff; font:inherit; font-size:.78rem; font-weight:800; box-shadow:0 7px 16px #216dd233; cursor:pointer; transition:transform .15s,box-shadow .15s; }
    .login-button:hover { transform:translateY(-1px); box-shadow:0 10px 20px #216dd23d; }
    .login-button:disabled { opacity:.65; cursor:wait; transform:none; }
    .login-button>.bi { font-size:.9rem; }
    .auth-error { margin:.25rem 0; color:#b53d37; font-size:.65rem; line-height:1.4; }
    .login-divider { display:flex; align-items:center; gap:.7rem; margin:1.1rem 0 .8rem; color:#9ba7ba; }
    .login-divider span { height:1px; flex:1; background:#e5eaf2; }
    .login-divider small { font-size:.58rem; }
    .school-login-link { min-height:2.6rem; display:flex; align-items:center; justify-content:center; gap:.5rem; border:1px solid #e0e8f3; border-radius:.58rem; color:#35557f; text-decoration:none; font-size:.65rem; font-weight:700; }
    .school-login-link:hover { border-color:#a8c5eb; background:#f7faff; }
    .school-login-link>.bi { color:#2d76d2; font-size:1rem; }
    .secure-note { display:flex; align-items:center; justify-content:center; gap:.35rem; margin:1rem 0 0; color:#8c99ad; font-size:.56rem; text-align:center; }
    .secure-note>.bi { color:#38a579; font-size:.8rem; }
    .login-panel footer { margin-top:auto; padding-top:2rem; color:#a1acbd; font-size:.55rem; }
    .login-panel footer span { padding:0 .25rem; color:#cfdae9; }
    @media(max-width:991px) { .auth-page { display:block; } .auth-shell { width:100%; min-height:100vh; } .hero-panel { min-height:34rem; } .login-panel { min-height:36rem; } }
    @media(max-width:700px) { .auth-page { display:block; padding:0; background:#f0f4fc; } .auth-shell { border:0; border-radius:0; } .hero-panel { min-height:25rem; padding:1.45rem 1.3rem 1.2rem; } .brand-symbol { width:2.9rem; height:2.75rem; } .brand-symbol>.bi-book-half { font-size:2.4rem; } .hero-brand strong { font-size:1.1rem; } .hero-brand small { font-size:.61rem; } .hero-copy { margin-top:2.2rem; } .hero-copy h1 { max-width:25rem; font-size:clamp(2rem,9vw,2.75rem); } .hero-description { max-width:18rem; font-size:.78rem; } .hero-campus { right:-3.8rem; width:88%; height:57%; opacity:.88; } .hero-features { left:1.1rem; right:1.1rem; bottom:1.3rem; grid-template-columns:repeat(4,1fr); } .hero-features>div { min-width:0; padding:0 .25rem; } .hero-features small { font-size:.52rem; } .feature-glyph { width:1.3rem; height:1.3rem; font-size:1rem; }  .login-panel { min-height:31rem; padding:2rem 1.25rem 1.4rem; } .login-card { width:min(100%,27rem); } .login-panel footer { padding-top:1.5rem; } }
    @media(max-width:380px) { .hero-panel { min-height:23rem; } .hero-copy { margin-top:1.7rem; } .hero-campus { height:53%; } .hero-features { bottom:1.1rem; } .hero-features small { font-size:.47rem; } .form-options { flex-direction:column; } .recovery-hint { max-width:none; text-align:left; } }
    .auth-page { background:radial-gradient(ellipse at 5% 10%,#d8e8ff 0,transparent 34%),radial-gradient(ellipse at 94% 85%,#e4eaff 0,transparent 32%),#eef3fc; }
    .auth-shell { border-color:#cbd8ec; border-radius:1.55rem; box-shadow:0 28px 75px #15356824,0 3px 12px #1535680a; }
    .hero-panel { background:linear-gradient(135deg,#e7f1ff 0%,#d2e5ff 48%,#a9cefa 100%); }
    .hero-wash { background:radial-gradient(ellipse at 12% 42%,#ffffffeb 0%,#ffffff89 33%,transparent 67%),linear-gradient(115deg,transparent 40%,#2c78cd2b 100%); }
    .hero-panel::after { position:absolute; z-index:3; right:0; bottom:0; left:0; height:.45rem; background:linear-gradient(90deg,#1c5cba 0%,#3585e5 62%,#f39c24 62%,#f39c24 100%); content:''; }
    .brand-symbol { width:4rem; height:3.7rem; }
    .brand-symbol>.bi-book-half { font-size:3.45rem; filter:drop-shadow(0 5px 6px #1857a32a); }
    .hero-brand strong { font-size:1.58rem; }
    .hero-copy { margin-top:clamp(2.8rem,7vh,6rem); }
    .hero-copy h1 { font-size:clamp(2.55rem,4.4vw,4.15rem); }
    .hero-description { max-width:27rem; font-size:clamp(1rem,1.5vw,1.18rem); }
    .hero-features { left:clamp(1.6rem,5vw,4rem); right:auto; bottom:clamp(2rem,5vw,3.5rem); padding:.85rem .3rem; border:1px solid #ffffffa8; border-radius:1rem; background:#ffffffad; box-shadow:0 14px 35px #173c6a1b; backdrop-filter:blur(12px); }
    .hero-features>div { min-width:5.3rem; padding:0 .8rem; }
    .feature-glyph { font-size:1.42rem; }
    .hero-features small { font-size:.67rem; }
    .hero-campus { width:min(78%,58rem); }
    .login-panel { position:relative; border-left:1px solid #edf1f7; background:radial-gradient(ellipse at 100% 0%,#edf4ff 0,transparent 36%),linear-gradient(155deg,#fff 0%,#fff 66%,#f5f8ff 100%); }
    .login-card { width:min(100%,26rem); padding:clamp(1.35rem,2.3vw,2rem); border:1px solid #e4ebf5; border-radius:1.2rem; background:#ffffffed; box-shadow:0 18px 45px #173b6d12; }
    .login-emblem { width:4.5rem; height:4.5rem; margin-bottom:1.25rem; border-width:5px; box-shadow:0 9px 22px #306cc329; }
    .login-emblem>.bi { font-size:2.2rem; }
    .login-kicker { font-size:.62rem; }
    .login-card h2 { font-size:clamp(1.7rem,2vw,1.95rem); }
    .login-subtitle { margin-bottom:1.65rem; font-size:.86rem; }
    form { gap:.55rem; }
    .input-label { margin-top:.45rem; font-size:.73rem; }
    .input-wrap { min-height:3.15rem; gap:.78rem; padding:0 .9rem; border-color:#d8e3f1; border-radius:.72rem; }
    .input-wrap input { min-height:3rem; font-size:.8rem; }
    .input-wrap>.bi { font-size:1.08rem; }
    .password-toggle { width:2rem; height:2rem; border-radius:.55rem; font-size:.9rem; }
    .form-options { margin:.6rem 0 .25rem; }
    .remember-option,.recovery-link { font-size:.68rem; }
    .login-button { min-height:3rem; margin-top:.4rem; border-radius:.72rem; font-size:.83rem; box-shadow:0 10px 22px #216dd23b; }
    .school-login-link { min-height:2.85rem; border-radius:.68rem; font-size:.7rem; }
    .secure-note { margin-top:1.15rem; font-size:.61rem; }
    .login-panel footer { color:#7c8ba1; font-size:.62rem; }
    @media(max-width:700px) { .brand-symbol { width:2.9rem; height:2.75rem; } .brand-symbol>.bi-book-half { font-size:2.4rem; } .hero-campus { right:-3.8rem; width:88%; height:57%; opacity:.88; } }
    @media(max-width:700px) { .auth-shell { border-radius:0; } .hero-panel { min-height:25rem; } .hero-copy { margin-top:2.2rem; } .hero-copy h1 { font-size:clamp(2rem,9vw,2.75rem); } .hero-description { font-size:.78rem; } .hero-features { bottom:1.3rem; left:1.1rem; right:1.1rem; padding:.55rem .15rem; } .hero-features>div { min-width:0; padding:0 .25rem; } .hero-features small { font-size:.52rem; } .feature-glyph { width:1.3rem; height:1.3rem; font-size:1rem; } .login-panel { min-height:31rem; border-left:0; } .login-card { width:min(100%,27rem); padding:1.35rem; } }
  `],
})
export class PlatformLoginPage implements OnInit {
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  email = '';
  password = '';
  error = '';
  busy = false;
  showPassword = false;
  rememberEmail = false;
  showRecoveryHelp = false;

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
    try {
      await this.sessions.loginPlatform(this.email.trim(), this.password);
      this.persistEmailPreference();
      await this.router.navigateByUrl('/platform/dashboard');
    } catch {
      this.error = 'Sign in failed. Check your email and password.';
    } finally {
      this.busy = false;
    }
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

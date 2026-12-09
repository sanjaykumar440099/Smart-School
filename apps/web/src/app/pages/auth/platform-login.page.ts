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
      <section class="auth-shell" aria-label="Smart School Super Admin sign in">
        <div class="hero-panel">
          <div class="hero-wash"></div>
          <a class="hero-brand" routerLink="/" aria-label="Smart School home">
            <span class="brand-symbol" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M5 18.5 24 9l19 9.5L24 28 5 18.5Z"/><path d="M12 23v9.5c6.4 6 17.6 6 24 0V23l-12 6-12-6Z"/><path d="M42 20v11"/></svg><i>✦</i></span>
            <span><strong>Smart <em>School</em></strong><small>Manage · Connect · Grow</small></span>
          </a>
          <div class="hero-copy">
            <p class="hero-kicker"><span></span> THE SCHOOL NETWORK, REIMAGINED</p>
            <h1>Empowering schools<br />for a brighter future.</h1>
            <p class="hero-description">A complete school management platform for a smarter tomorrow.</p>
          </div>
          <div class="hero-features" aria-label="Platform features">
            <div><span class="feature-glyph">▦</span><small>Multi-school<br />management</small></div>
            <div><span class="feature-glyph">⌁</span><small>Powerful<br />insights</small></div>
            <div><span class="feature-glyph">✓</span><small>Secure &amp;<br />reliable</small></div>
            <div><span class="feature-glyph">◎</span><small>Multi-language<br />support</small></div>
          </div>
          <svg class="hero-campus" viewBox="0 0 780 480" role="img" aria-label="Illustration of students arriving at a school campus" fill="none">
            <defs>
              <linearGradient id="campusSky" x1="390" y1="0" x2="390" y2="480" gradientUnits="userSpaceOnUse"><stop stop-color="#91C5FF"/><stop offset="1" stop-color="#E6F3FF"/></linearGradient>
              <linearGradient id="campusGround" x1="390" y1="265" x2="390" y2="480" gradientUnits="userSpaceOnUse"><stop stop-color="#C4E7C2"/><stop offset="1" stop-color="#78B87F"/></linearGradient>
              <linearGradient id="campusBuilding" x1="515" y1="105" x2="515" y2="385" gradientUnits="userSpaceOnUse"><stop stop-color="#FFFDF7"/><stop offset="1" stop-color="#F0D6B6"/></linearGradient>
              <filter id="campusShadow" x="270" y="73" width="468" height="340" color-interpolation-filters="sRGB"><feGaussianBlur stdDeviation="9"/></filter>
            </defs>
            <path d="M0 0h780v480H0z" fill="url(#campusSky)"/>
            <circle cx="667" cy="72" r="31" fill="#FFE49A"/>
            <path d="M0 178c78-70 147-67 215-14 52 40 85 24 126-7 60-45 101-32 157 9 58 42 106 30 161-7 46-31 82-23 121 3v101H0V178Z" fill="#D2E8F7" opacity=".75"/>
            <path d="M0 249c74-37 142-35 212 5 58 34 109 28 171-9 58-34 112-31 173 1 79 41 142 34 224-11v245H0V249Z" fill="#B5D8AE"/>
            <ellipse cx="505" cy="394" rx="244" ry="34" fill="#426D69" opacity=".16" filter="url(#campusShadow)"/>
            <path d="M274 375V177l230-91 230 91v198H274Z" fill="url(#campusBuilding)" stroke="#D1B89D" stroke-width="3"/>
            <path d="m253 180 251-104 251 104H253Z" fill="#F5A33C"/>
            <path d="m481 83 23-32 23 32" fill="#E8872F"/>
            <path d="M462 103h42v67h-42z" fill="#FFF2DA"/>
            <path d="M322 197h52v58h-52zm86 0h52v58h-52zm184 0h52v58h-52zm-270 85h52v58h-52zm86 0h52v58h-52zm98 0h52v58h-52zm86 0h52v58h-52z" fill="#90C4F1" stroke="#FFFDF7" stroke-width="8"/>
            <path d="M478 264h63v111h-63z" fill="#4C75A4"/><path d="M500 315h19v60h-19z" fill="#F6C576"/>
            <path d="M385 167h238" stroke="#D8C0A2" stroke-width="3"/><path d="M432 167v208m99-208v208" stroke="#D8C0A2" stroke-width="3"/>
            <path d="M0 374c132-31 237-13 325 33 68 36 118 47 192 42 91-5 172-45 263-49v80H0v-106Z" fill="url(#campusGround)"/>
            <path d="M0 427c145-19 257-2 361 34 105 37 243 25 419-29v48H0v-53Z" fill="#4C9A68" opacity=".63"/>
            <g><path d="M78 375c-1-51 15-83 42-83 26 0 42 32 41 83" fill="#48A86D"/><circle cx="121" cy="281" r="37" fill="#5DBD7D"/><path d="M120 314v69" stroke="#856644" stroke-width="9" stroke-linecap="round"/></g>
            <g><path d="M694 376c-1-45 13-72 36-72 23 0 37 27 36 72" fill="#3B9C68"/><circle cx="730" cy="275" r="32" fill="#59B97A"/><path d="M729 307v76" stroke="#856644" stroke-width="8" stroke-linecap="round"/></g>
            <g transform="translate(264 273)"><path d="M18 94 24 35q21-23 45 0l8 59" fill="#EAF3FA"/><path d="M24 46 4 81l12 8 24-28m24-15 18 37-12 7-23-27" fill="#F2C7A0"/><path d="m27 40 33 2 12 54H22l5-56Z" fill="#2475C7"/><path d="m25 41 18 18 17-17" stroke="#163D73" stroke-width="5"/><path d="M31 94 24 158m38-64 11 64" stroke="#294A74" stroke-width="13" stroke-linecap="round"/><path d="M21 157H7m69 0h-13" stroke="#263A58" stroke-width="10" stroke-linecap="round"/><circle cx="47" cy="19" r="19" fill="#C9875D"/><path d="M28 19c2-18 13-27 27-20 8 4 11 11 10 20-8-3-19-9-25-15-1 7-5 12-12 15Z" fill="#27334A"/><path d="M20 44 3 94l17 6 20-40" fill="#EAF3FA"/><rect x="4" y="54" width="25" height="37" rx="8" transform="rotate(10 4 54)" fill="#F4A2AF"/><path d="M28 54h23v28H28z" fill="#F7C067"/></g>
            <g transform="translate(396 292)"><path d="M17 80 20 30q22-20 45 0l8 50" fill="#F5EFF4"/><path d="M25 40 5 69l11 9 23-24m23-14 17 32-11 8-22-26" fill="#D79B79"/><path d="m23 36 37 1 12 44H19l4-45Z" fill="#E55F87"/><path d="M29 38 42 54l15-16" stroke="#A43260" stroke-width="5"/><path d="M28 79 22 142m39-63 11 63" stroke="#354F78" stroke-width="12" stroke-linecap="round"/><path d="M20 141H6m68 0H61" stroke="#293C59" stroke-width="9" stroke-linecap="round"/><circle cx="44" cy="17" r="18" fill="#D59773"/><path d="M27 18c0-15 10-25 22-23 11 1 17 11 14 23-8-2-15-7-23-15-2 8-6 12-13 15Z" fill="#302B37"/><path d="M24 38 8 78l15 6 20-34" fill="#F5EFF4"/><rect x="2" y="51" width="23" height="33" rx="7" transform="rotate(11 2 51)" fill="#315F98"/><path d="M25 48h25v32H25z" fill="#F6C46E"/></g>
          </svg>
          <div class="hero-wave"><span></span></div>
        </div>

        <section class="login-panel">
          <div class="login-card">
            <div class="login-emblem" aria-hidden="true"><svg viewBox="0 0 48 48"><path d="M24 4a20 20 0 1 0 0 40 20 20 0 0 0 0-40Z"/><circle cx="24" cy="18" r="7"/><path d="M11 37c2-7 7-11 13-11s11 4 13 11"/><path d="m8 11 2-3m30 3-2-3"/></svg></div>
            <p class="login-kicker">PLATFORM ADMINISTRATION</p>
            <h2>Super Admin Login</h2>
            <p class="login-subtitle">Access your Smart School platform</p>

            <form (ngSubmit)="submit()">
              <label class="input-label" for="platform-email">Email address</label>
              <div class="input-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 5h18v14H3zM3 6l9 7 9-7" /></svg><input id="platform-email" name="email" type="email" autocomplete="username" required [(ngModel)]="email" placeholder="Enter your email address" /></div>
              <label class="input-label" for="platform-password">Password</label>
              <div class="input-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3" /></svg><input id="platform-password" name="password" [type]="showPassword ? 'text' : 'password'" autocomplete="current-password" required [(ngModel)]="password" placeholder="Enter your password" /><button class="password-toggle" type="button" (click)="showPassword = !showPassword" [attr.aria-label]="showPassword ? 'Hide password' : 'Show password'" [attr.aria-pressed]="showPassword">{{ showPassword ? 'Hide' : 'Show' }}</button></div>
              @if (error) { <p class="auth-error" role="alert">{{ error }}</p> }
              <div class="form-options"><label class="remember-option"><input type="checkbox" name="rememberEmail" [(ngModel)]="rememberEmail" /><span>Remember email</span></label><span class="recovery-hint">Need access? Contact your platform owner.</span></div>
              <button class="login-button" type="submit" [disabled]="busy"><span aria-hidden="true">↪</span>{{ busy ? 'Signing in…' : 'Login' }}</button>
            </form>

            <div class="login-divider"><span></span><small>OR</small><span></span></div>
            <a class="school-login-link" routerLink="/login"><span aria-hidden="true">⌂</span> School administrator sign in</a>
            <p class="secure-note"><span aria-hidden="true">◈</span> Secure access for authorized platform administrators</p>
          </div>
          <footer>© 2026 Smart School <span>·</span> Platform operations</footer>
        </section>
      </section>
    </main>
  `,
  styles: [`
    :host { display:block; min-height:100vh; }
    .auth-page { min-height:100vh; display:grid; place-items:center; padding:clamp(.6rem,2vw,1.5rem); background:radial-gradient(circle at 8% 8%,#d8e7ff 0,transparent 34%),#eef3fc; color:#14274d; }
    .auth-shell { width:min(100%,1560px); min-height:min(880px,calc(100vh - 2.2rem)); display:grid; grid-template-columns:minmax(0,1.18fr) minmax(25rem,.82fr); overflow:hidden; border:1px solid #d6dfef; border-radius:1.35rem; background:#fff; box-shadow:0 18px 55px #203a641c; }
    .hero-panel { min-height:620px; position:relative; overflow:hidden; isolation:isolate; padding:clamp(1.6rem,5vw,4rem); background:linear-gradient(135deg,#eaf3ff 0%,#d7e9ff 45%,#acd2ff 100%); }
    .hero-wash { position:absolute; z-index:-1; inset:0; background:radial-gradient(ellipse at 13% 42%,#ffffffd9 0%,#ffffff7a 31%,transparent 64%),linear-gradient(115deg,transparent 45%,#61a6f544 100%); }
    .hero-brand { position:relative; z-index:2; display:inline-flex; align-items:center; gap:.85rem; color:#163568; text-decoration:none; }
    .brand-symbol { position:relative; width:3.65rem; height:3.35rem; display:grid; place-items:center; color:#1763c0; }
    .brand-symbol svg { width:100%; height:100%; fill:currentColor; }
    .brand-symbol svg path:last-child { fill:none; stroke:#fff; stroke-width:2; stroke-linecap:round; }
    .brand-symbol i { position:absolute; top:-.35rem; left:1.45rem; color:#f19a22; font-size:1.05rem; font-style:normal; }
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
    .feature-glyph { width:1.6rem; height:1.6rem; display:grid; place-items:center; color:#1878d4; font-size:1.25rem; font-weight:850; }
    .hero-features>div:nth-child(3) .feature-glyph { color:#0e9ba6; }
    .hero-features small { font-size:.61rem; font-weight:650; line-height:1.35; }
    .hero-campus { position:absolute; z-index:1; right:-2.2rem; bottom:0; width:min(73%,52rem); height:68%; object-fit:contain; object-position:right bottom; }
    .hero-wave { position:absolute; z-index:1; right:0; bottom:0; left:0; height:4.3rem; overflow:hidden; background:linear-gradient(105deg,#2459ad,#377de0); clip-path:polygon(0 28%,18% 78%,46% 81%,70% 100%,100% 69%,100% 100%,0 100%); }
    .hero-wave span { position:absolute; inset:0; background:#f49a24; clip-path:polygon(57% 77%,75% 92%,100% 51%,100% 70%,77% 100%,58% 87%); }
    .login-panel { min-width:0; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:clamp(1.5rem,4vw,3.5rem); background:linear-gradient(155deg,#fff 0%,#fff 66%,#f7f9ff 100%); }
    .login-card { width:min(100%,25rem); margin:auto 0; }
    .login-emblem { width:4.15rem; height:4.15rem; display:grid; place-items:center; margin:0 auto 1.05rem; border:7px solid #edf4ff; border-radius:50%; background:linear-gradient(145deg,#dceaff,#b5d2ff); color:#206bd0; box-shadow:0 5px 16px #306cc31b; }
    .login-emblem svg { width:2.5rem; height:2.5rem; fill:none; stroke:currentColor; stroke-width:2; stroke-linecap:round; stroke-linejoin:round; }
    .login-emblem svg circle:first-child { fill:#2978dd; stroke:none; }
    .login-emblem svg circle:nth-child(2) { fill:#fff; stroke:none; }
    .login-emblem svg path { stroke:#2368c4; }
    .login-kicker { margin:0 0 .32rem; color:#5380bd; font-size:.59rem; font-weight:850; letter-spacing:.16em; text-align:center; }
    .login-card h2 { margin:0; color:#102b5e; font-size:1.65rem; font-weight:850; letter-spacing:-.045em; text-align:center; }
    .login-subtitle { margin:.32rem 0 1.5rem; color:#607393; font-size:.8rem; text-align:center; }
    form { display:grid; gap:.42rem; }
    .input-label { margin:.35rem 0 0; color:#334c74; font-size:.68rem; font-weight:700; }
    .input-wrap { min-width:0; min-height:2.85rem; display:flex; align-items:center; gap:.7rem; padding:0 .8rem; border:1px solid #dce5f1; border-radius:.62rem; background:#fff; box-shadow:0 2px 6px #213c6410; transition:border-color .15s,box-shadow .15s; }
    .input-wrap:focus-within { border-color:#6a9ce2; box-shadow:0 0 0 3px #3b82f61c; }
    .input-wrap>svg { width:1.15rem; height:1.15rem; flex:0 0 1.15rem; fill:none; stroke:#294b7e; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; }
    .input-wrap input { width:100%; min-width:0; min-height:2.7rem; border:0; outline:0; background:transparent; color:#253d64; font:inherit; font-size:.75rem; }
    .input-wrap input::placeholder { color:#96a4ba; }
    .password-toggle { flex:0 0 auto; padding:.28rem .38rem; border:0; border-radius:.35rem; background:transparent; color:#3371c1; font:inherit; font-size:.58rem; font-weight:750; cursor:pointer; }
    .password-toggle:hover { background:#edf4ff; }
    .form-options { display:flex; align-items:flex-start; justify-content:space-between; gap:.7rem; margin:.5rem 0 .2rem; }
    .remember-option { display:flex; align-items:center; gap:.38rem; color:#344b70; font-size:.63rem; white-space:nowrap; cursor:pointer; }
    .remember-option input { width:.9rem; height:.9rem; margin:0; accent-color:#1f70d3; }
    .recovery-hint { max-width:12rem; color:#8795aa; font-size:.57rem; text-align:right; }
    .login-button { min-height:2.75rem; display:flex; align-items:center; justify-content:center; gap:.45rem; margin-top:.25rem; border:0; border-radius:.62rem; background:linear-gradient(100deg,#1767c8,#2379de); color:#fff; font:inherit; font-size:.78rem; font-weight:800; box-shadow:0 7px 16px #216dd233; cursor:pointer; transition:transform .15s,box-shadow .15s; }
    .login-button:hover { transform:translateY(-1px); box-shadow:0 10px 20px #216dd23d; }
    .login-button:disabled { opacity:.65; cursor:wait; transform:none; }
    .login-button>span { font-size:.92rem; }
    .auth-error { margin:.25rem 0; color:#b53d37; font-size:.65rem; line-height:1.4; }
    .login-divider { display:flex; align-items:center; gap:.7rem; margin:1.1rem 0 .8rem; color:#9ba7ba; }
    .login-divider span { height:1px; flex:1; background:#e5eaf2; }
    .login-divider small { font-size:.58rem; }
    .school-login-link { min-height:2.6rem; display:flex; align-items:center; justify-content:center; gap:.5rem; border:1px solid #e0e8f3; border-radius:.58rem; color:#35557f; text-decoration:none; font-size:.65rem; font-weight:700; }
    .school-login-link:hover { border-color:#a8c5eb; background:#f7faff; }
    .school-login-link>span { color:#2d76d2; font-size:1rem; }
    .secure-note { display:flex; align-items:center; justify-content:center; gap:.35rem; margin:1rem 0 0; color:#8c99ad; font-size:.56rem; text-align:center; }
    .secure-note span { color:#38a579; font-size:.8rem; }
    .login-panel footer { margin-top:auto; padding-top:2rem; color:#a1acbd; font-size:.55rem; }
    .login-panel footer span { padding:0 .25rem; color:#cfdae9; }
    @media(max-width:900px) { .auth-shell { grid-template-columns:minmax(0,1fr) minmax(22rem,.82fr); } .hero-panel { padding:2rem; } .hero-copy h1 { font-size:2.55rem; } .hero-campus { width:83%; height:63%; right:-3rem; } .hero-features { left:2rem; bottom:1.75rem; } .hero-features>div { padding:0 .4rem; } }
    @media(max-width:700px) { .auth-page { display:block; padding:0; background:#f0f4fc; } .auth-shell { width:100%; min-height:100vh; grid-template-columns:1fr; border:0; border-radius:0; } .hero-panel { min-height:25rem; padding:1.45rem 1.3rem 1.2rem; } .brand-symbol { width:2.9rem; height:2.75rem; } .hero-brand strong { font-size:1.1rem; } .hero-brand small { font-size:.61rem; } .hero-copy { margin-top:2.2rem; } .hero-copy h1 { max-width:25rem; font-size:clamp(2rem,9vw,2.75rem); } .hero-description { max-width:18rem; font-size:.78rem; } .hero-campus { right:-3.8rem; width:88%; height:57%; opacity:.88; } .hero-features { left:1.1rem; right:1.1rem; bottom:1.3rem; grid-template-columns:repeat(4,1fr); } .hero-features>div { min-width:0; padding:0 .25rem; } .hero-features small { font-size:.52rem; } .feature-glyph { width:1.3rem; height:1.3rem; font-size:1rem; } .hero-wave { height:2.8rem; } .login-panel { min-height:31rem; padding:2rem 1.25rem 1.4rem; } .login-card { width:min(100%,27rem); } .login-panel footer { padding-top:1.5rem; } }
    @media(max-width:380px) { .hero-panel { min-height:23rem; } .hero-copy { margin-top:1.7rem; } .hero-campus { height:53%; } .hero-features { bottom:1.1rem; } .hero-features small { font-size:.47rem; } .form-options { flex-direction:column; } .recovery-hint { max-width:none; text-align:left; } }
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

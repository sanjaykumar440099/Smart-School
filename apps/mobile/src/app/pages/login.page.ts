import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonInput, IonItem, IonLabel, IonNote, IonSpinner } from '@ionic/angular';
import { SessionService } from '../../../../web/src/app/core/auth/session.service';
import { TenantBrandingService } from '../../../../web/src/app/core/tenant/tenant-branding.service';

type MobileRole = 'PARENT' | 'TEACHER';

@Component({
  selector: 'mobile-login-page',
  imports: [FormsModule, IonButton, IonContent, IonInput, IonItem, IonLabel, IonNote, IonSpinner],
  template: `
    <ion-content [fullscreen]="true" class="login-content">
      <main class="login-shell" [class.teacher-theme]="selectedRole === 'TEACHER'">
        <section class="brand-block" aria-label="School sign in">
          <div class="brand-row">
            @if (branding.branding().logoUrl; as logoUrl) {
              <img class="brand-logo" [src]="logoUrl" [alt]="branding.schoolName() + ' logo'" />
            } @else {
              <div class="brand-icon" aria-hidden="true">
                <svg viewBox="0 0 48 48" fill="none"><path d="M5 18.5 24 9l19 9.5L24 28 5 18.5Z" fill="currentColor"/><path d="M12 23v9.5c6.4 6 17.6 6 24 0V23l-12 6-12-6Z" fill="currentColor"/><path d="M42 20v11" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>
              </div>
            }
            <div><strong>{{ branding.schoolName() }}</strong><small>Learn · Grow · Excel</small></div>
          </div>
          <div class="hero-art" aria-hidden="true">
            <span class="art-sun"></span><span class="art-building building-one"></span><span class="art-building building-two"></span>
            <span class="art-book"><i></i><i></i></span>
            <span class="art-caption">A brighter future starts here</span>
          </div>
        </section>

        <form class="login-card" (ngSubmit)="submit()">
          @if (changing) {
            <h1>Choose your password</h1>
            <p class="card-hint">{{ email }} · Use 16–128 characters. Choose a password different from your temporary one.</p>
            <ion-item lines="none" class="field">
              <ion-input label="New password" labelPlacement="stacked" type="password" autocomplete="new-password" name="newPassword" [(ngModel)]="newPassword" />
            </ion-item>
            <ion-item lines="none" class="field">
              <ion-input label="Confirm password" labelPlacement="stacked" type="password" autocomplete="new-password" name="confirm" [(ngModel)]="confirm" />
            </ion-item>
            <button type="button" [disabled]="busy" (click)="reset()">Back to sign in</button>
          } @else {
          <p class="eyebrow">WELCOME BACK</p>
          <h1>{{ selectedRole === 'PARENT' ? 'Parent Login' : 'Teacher Login' }}</h1>
          <p class="card-hint">{{ selectedRole === 'PARENT' ? 'Stay connected with your child’s school day.' : 'Sign in to manage your classes and learning.' }}</p>

          <div class="role-switch" aria-label="Choose app role">
            <button type="button" [class.active]="selectedRole === 'PARENT'" [attr.aria-pressed]="selectedRole === 'PARENT'" (click)="selectRole('PARENT')" [disabled]="busy">Parent</button>
            <button type="button" [class.active]="selectedRole === 'TEACHER'" [attr.aria-pressed]="selectedRole === 'TEACHER'" (click)="selectRole('TEACHER')" [disabled]="busy">Teacher</button>
          </div>

          <ion-item lines="none" class="field">
            <ion-label position="stacked">Email address</ion-label>
            <ion-input type="email" name="email" autocomplete="username" required [(ngModel)]="email" placeholder="you@school.edu" />
          </ion-item>
          <ion-item lines="none" class="field">
            <ion-label position="stacked">Password</ion-label>
            <ion-input type="password" name="password" autocomplete="current-password" required [(ngModel)]="password" placeholder="Enter your password" />
          </ion-item>
          }
          @if (error) { <ion-note color="danger" class="error-note" role="alert">{{ error }}</ion-note> }
          <ion-button expand="block" type="submit" [disabled]="busy">
            @if (busy) { <ion-spinner name="crescent" /> } @else if (changing) { Save password and sign in } @else { Sign in as {{ selectedRole === 'PARENT' ? 'Parent' : 'Teacher' }} }
          </ion-button>
          <p class="roles-note">School administrators can sign in to the web app.</p>
        </form>
        <footer><span class="secure-mark" aria-hidden="true">✓</span> Secure access provided by your school</footer>
      </main>
    </ion-content>
  `,
  styles: [`
    :host { display:block; height:100%; }
    .login-content { --background:#edf6ef; }
    .login-shell { --mobile-accent:#0aa466; --mobile-accent-soft:#e6f6ed; min-height:100%; display:flex; flex-direction:column; justify-content:center; width:min(100% - 2rem,27rem); margin:auto; padding:1.4rem 0 1rem; }
    .login-shell.teacher-theme { --mobile-accent:#1264dc; --mobile-accent-soft:#eaf1ff; }
    .brand-block { overflow:hidden; position:relative; padding:1rem 1.15rem 0; border-radius:1.5rem 1.5rem 0 0; background:linear-gradient(145deg,#e8f7ed,#f8fcf8 65%,#e6f3ee); }
    .teacher-theme .brand-block { background:linear-gradient(145deg,#e6efff,#f7faff 65%,#e7f1ff); }
    .brand-row { position:relative; z-index:1; display:flex; align-items:center; gap:.75rem; color:#123c2b; }
    .teacher-theme .brand-row { color:#123970; }
    .brand-row strong,.brand-row small { display:block; }
    .brand-row strong { font-size:1.05rem; font-weight:800; letter-spacing:-.035em; }
    .brand-row small { margin-top:.12rem; color:#74857a; font-size:.68rem; }
    .brand-icon,.brand-logo { width:2.8rem; height:2.8rem; flex:0 0 2.8rem; border-radius:.9rem; }
    .brand-icon { display:grid; place-items:center; background:var(--mobile-accent); color:#fff; }
    .brand-icon svg { width:2rem; height:2rem; }
    .brand-logo { object-fit:contain; padding:.2rem; background:#fff; }
    .hero-art { position:relative; height:clamp(8rem,31vw,10rem); margin:.65rem -.2rem 0; overflow:hidden; border-radius:1rem 1rem 0 0; background:linear-gradient(180deg,#d6edfc,#f3faf8); }
    .teacher-theme .hero-art { background:linear-gradient(180deg,#b9dcff,#e9f5ff); }
    .hero-art::before,.hero-art::after { position:absolute; bottom:-2.8rem; width:13rem; height:6.5rem; border-radius:50%; background:#b9e7bb; content:""; }
    .hero-art::before { left:-2.6rem; }
    .hero-art::after { right:-2.1rem; background:#9bdc9e; }
    .teacher-theme .hero-art::before { background:#a9cafa; }
    .teacher-theme .hero-art::after { background:#83b6f4; }
    .art-sun { position:absolute; top:1.1rem; right:16%; width:2.2rem; height:2.2rem; border-radius:50%; background:#ffdf91; }
    .art-building { position:absolute; z-index:1; bottom:.65rem; display:block; width:4rem; height:4.5rem; border-radius:.35rem .35rem 0 0; background:#a4d9ad; clip-path:polygon(50% 0,100% 24%,100% 100%,0 100%,0 24%); }
    .building-one { left:20%; transform:scale(.8); opacity:.72; }
    .building-two { right:20%; height:5rem; background:#91cda0; }
    .teacher-theme .art-building { background:#9bbfee; }
    .teacher-theme .building-two { background:#80afe7; }
    .art-book { position:absolute; z-index:2; left:calc(50% - 1.5rem); bottom:.45rem; width:3rem; height:2.2rem; display:flex; gap:2px; transform:rotate(-7deg); }
    .art-book i { flex:1; border-radius:.55rem .2rem .2rem .25rem; background:#fff; box-shadow:0 2px 7px #244d3520; }
    .art-book i+ i { border-radius:.2rem .55rem .25rem .2rem; }
    .art-caption { position:absolute; z-index:3; right:1rem; bottom:.75rem; color:#478057; font-size:.62rem; font-weight:700; }
    .teacher-theme .art-caption { color:#3b6ba5; }
    .login-card { position:relative; z-index:2; margin-top:-.55rem; padding:1.4rem; border:1px solid #e9eeeb; border-radius:1.25rem; background:#fff; box-shadow:0 1rem 2.8rem #15342518; }
    .eyebrow { margin:0 0 .35rem; color:var(--mobile-accent); font-size:.64rem; letter-spacing:.14em; font-weight:800; }
    .login-card h1 { margin:0; color:#17231c; font-size:1.55rem; font-weight:800; letter-spacing:-.045em; }
    .card-hint,.roles-note { color:#7a887f; font-size:.75rem; line-height:1.45; }
    .card-hint { margin:.3rem 0 1rem; }
    .role-switch { display:grid; grid-template-columns:1fr 1fr; gap:.25rem; margin:0 0 1rem; padding:.25rem; border-radius:.75rem; background:#f1f4f2; }
    .role-switch button { min-height:2.45rem; border:0; border-radius:.55rem; background:transparent; color:#78857d; font:inherit; font-size:.78rem; font-weight:700; }
    .role-switch button.active { background:#fff; color:var(--mobile-accent); box-shadow:0 1px 5px #14271b15; }
    .field { --background:#fff; --border-color:#dfe8e2; --border-radius:.72rem; --padding-start:.75rem; --inner-padding-end:.75rem; margin:.65rem 0; border:1px solid #e1e9e3; border-radius:.72rem; }
    ion-label { color:#53665a!important; font-size:.72rem!important; font-weight:700!important; }
    ion-input { min-height:2.55rem; color:#26372c; font-size:.84rem; }
    ion-button { height:3rem; margin:1.1rem 0 .45rem; --border-radius:.72rem; --background:var(--mobile-accent); font-size:.9rem; font-weight:750; }
    .roles-note { margin:.65rem 0 0; text-align:center; }
    .error-note { display:block; padding:.45rem .2rem 0; font-size:.75rem; }
    footer { display:flex; align-items:center; justify-content:center; gap:.4rem; padding:1rem .5rem 0; color:#89958d; font-size:.68rem; }
    .secure-mark { display:grid; place-items:center; width:1rem; height:1rem; border-radius:50%; background:#e1f4e7; color:#13834d; font-size:.65rem; font-weight:800; }
    @media(max-height:740px) { .login-shell { justify-content:flex-start; padding-top:.7rem; } .hero-art { height:7rem; } }
  `],
})
export class MobileLoginPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  changing = false;
  newPassword = '';
  confirm = '';

  reset(): void {
    this.changing = false;
    this.password = this.newPassword = this.confirm = this.error = '';
  }
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  readonly branding = inject(TenantBrandingService);
  selectedRole: MobileRole = 'PARENT';
  email = '';
  password = '';
  error = '';
  busy = false;

  ngOnInit(): void {
    const session = this.sessions.session();
    if (session?.kind !== 'school') return;
    if (session.role === 'PARENT') void this.router.navigateByUrl('/parent');
    if (session.role === 'TEACHER') void this.router.navigateByUrl('/teacher');
  }

  selectRole(role: MobileRole): void {
    this.selectedRole = role;
    this.error = '';
  }

  async submit(): Promise<void> {
    if (this.busy) return;
    if (this.changing && (this.newPassword.length < 16 || this.newPassword.length > 128 ||
        !this.newPassword.trim() || this.newPassword === this.password || this.confirm !== this.newPassword)) {
      this.error = 'Enter a different password of 16–128 characters and confirm it exactly.';
      return;
    }
    this.busy = true;
    this.error = '';
    try {
      await this.sessions.loginSchool(this.email.trim(), this.password, this.changing ? this.newPassword : undefined);
      this.reset();
      const role = this.sessions.session()?.role;
      if (role === 'PARENT' || role === 'TEACHER') {
        await this.router.navigateByUrl(role === 'PARENT' ? '/parent' : '/teacher');
      } else {
        await this.sessions.logout();
        this.error = 'This app is for parent and teacher accounts. Use the web app for school administration.';
      }
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.error?.code === 'PASSWORD_CHANGE_REQUIRED') {
        this.changing = true;
        return;
      }
      this.reset();
      this.error = 'Sign in failed. Check your account, password, and school address.';
    } finally {
      this.busy = false;
      this.changes.markForCheck();
    }
  }
}

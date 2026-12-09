import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { IonButton, IonContent, IonInput, IonItem, IonLabel, IonNote, IonSpinner } from '@ionic/angular';
import { SessionService } from '../../../../web/src/app/core/auth/session.service';

@Component({
  selector: 'mobile-login-page',
  imports: [FormsModule, IonButton, IonContent, IonInput, IonItem, IonLabel, IonNote, IonSpinner],
  template: `
    <ion-content [fullscreen]="true" class="login-content">
      <main class="login-shell">
        <section class="brand-block">
          <div class="brand-icon" aria-hidden="true">S</div>
          <p class="eyebrow">SMART SCHOOL</p>
          <h1>Your school,<br />closer every day.</h1>
          <p class="subtitle">Sign in to see your child's progress or manage your classroom.</p>
        </section>

        <form class="login-card" (ngSubmit)="submit()">
          <h2>Sign in</h2>
          <p class="card-hint">Use your school account. The school is matched from this address.</p>
          <ion-item lines="none" class="field">
            <ion-label position="stacked">Email address</ion-label>
            <ion-input type="email" name="email" autocomplete="username" required [(ngModel)]="email" placeholder="you@school.edu" />
          </ion-item>
          <ion-item lines="none" class="field">
            <ion-label position="stacked">Password</ion-label>
            <ion-input type="password" name="password" autocomplete="current-password" required [(ngModel)]="password" placeholder="Enter your password" />
          </ion-item>
          @if (error) { <ion-note color="danger" class="error-note" role="alert">{{ error }}</ion-note> }
          <ion-button expand="block" type="submit" [disabled]="busy">
            @if (busy) { <ion-spinner name="crescent" /> } @else { Continue }
          </ion-button>
          <p class="roles-note">For parents and teachers. School administrators can sign in to the web app.</p>
        </form>
        <footer>Secure access provided by your school</footer>
      </main>
    </ion-content>
  `,
  styles: [`
    :host { display:block; height:100%; }
    .login-content { --background:linear-gradient(155deg,#f0f4ff 0%,#f7f9fc 48%,#edf7f5 100%); }
    .login-shell { min-height:100%; display:flex; flex-direction:column; justify-content:center; width:min(100% - 2rem,28rem); margin:auto; padding:2.5rem 0; }
    .brand-block { padding:0 .5rem 1.8rem; }
    .brand-icon { display:grid; place-items:center; width:3rem; height:3rem; border-radius:1rem; background:#3a5bdc; color:#fff; font-size:1.5rem; font-weight:850; box-shadow:0 .7rem 1.5rem #3a5bdc33; }
    .eyebrow { margin:1.25rem 0 .35rem; color:#168b87; font-size:.7rem; letter-spacing:.16em; font-weight:850; }
    h1 { margin:0; color:#1b2435; font-size:clamp(2rem,9vw,2.8rem); line-height:1.08; font-weight:850; letter-spacing:-.04em; }
    .subtitle { max-width:23rem; margin:.8rem 0 0; color:#66728a; line-height:1.55; }
    .login-card { padding:1.25rem; border:1px solid #e5e9f2; border-radius:1.2rem; background:#fff; box-shadow:0 1rem 3rem #18244312; }
    .login-card h2 { margin:0; color:#1b2435; font-size:1.25rem; font-weight:800; }
    .card-hint,.roles-note { color:#66728a; font-size:.82rem; line-height:1.45; }
    .card-hint { margin:.35rem 0 1rem; }
    .field { --background:#f7f8fb; --border-radius:.8rem; margin:.6rem 0; }
    ion-label { font-weight:700; }
    ion-input { min-height:2.9rem; font-size:.95rem; }
    ion-button { height:3rem; margin:1.2rem 0 .5rem; --border-radius:.8rem; --background:#3a5bdc; font-weight:750; }
    .roles-note { margin:.8rem 0 0; text-align:center; }
    .error-note { display:block; padding:.5rem .2rem 0; }
    footer { padding:1rem; color:#8791a4; font-size:.75rem; text-align:center; }
    @media (max-height:700px) { .login-shell { justify-content:flex-start; } }
  `],
})
export class MobileLoginPage implements OnInit {
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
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

  async submit(): Promise<void> {
    this.busy = true;
    this.error = '';
    try {
      await this.sessions.loginSchool(this.email.trim(), this.password);
      const role = this.sessions.session()?.role;
      if (role === 'PARENT') await this.router.navigateByUrl('/parent');
      else if (role === 'TEACHER') await this.router.navigateByUrl('/teacher');
      else {
        await this.sessions.logout();
        this.error = 'This app is for parent and teacher accounts. Use the web app for school administration.';
      }
    } catch {
      this.error = 'Sign in failed. Check your account, password, and school address.';
    } finally {
      this.busy = false;
    }
  }
}

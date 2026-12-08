import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { TenantBrandingService } from '../../core/tenant/tenant-branding.service';

interface SchoolDashboardData {
  school: { id: string; name: string; slug: string; status: string };
  role: string;
  permissions: string[];
  enabledModules: string[];
}

interface SchoolMemberRow {
  status: string;
  user: { id: string; email: string; firstName: string; lastName: string; isActive?: boolean };
  role: { code: string; displayName: string };
}

interface SchoolBrandingData {
  browserTitle: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  headerColor: string;
  sidebarColor: string;
  themeMode: 'LIGHT' | 'DARK';
  defaultLanguage: 'EN' | 'HI';
  approvedFont: string;
  loginPageVariant: string;
}

@Component({
  selector: 'app-school-dashboard-page',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="admin-shell">
      <header class="admin-header">
        <div>
          <p class="eyebrow">School administration</p>
          <h1>{{ school?.name ?? branding.schoolName() }}</h1>
        </div>
        <button class="btn btn-outline-secondary" (click)="logout()">Sign out</button>
      </header>

      @if (loading) { <p class="status-message">Loading school workspace…</p> }
      @if (error) { <p class="alert alert-danger" role="alert">{{ error }}</p> }

      @if (school) {
        <section class="summary-grid" aria-label="School overview">
          <article class="summary-card"><span>Account status</span><strong>{{ school.status }}</strong></article>
          <article class="summary-card"><span>Your role</span><strong>{{ role }}</strong></article>
          <article class="summary-card"><span>Enabled modules</span><strong>{{ enabledModules.length }}</strong></article>
          <a class="summary-card students-link" routerLink="/school/students"><span>Student management</span><strong>Open directory →</strong></a>
          <a class="summary-card students-link" routerLink="/school/staff"><span>Teacher &amp; staff management</span><strong>Open team directory →</strong></a>
          <a class="summary-card students-link" routerLink="/school/attendance"><span>Attendance</span><strong>Open register →</strong></a>
          <a class="summary-card students-link" routerLink="/school/examinations"><span>Examinations</span><strong>Open exam workspace →</strong></a>
          <a class="summary-card students-link" routerLink="/school/learning"><span>Homework &amp; learning</span><strong>Manage classwork →</strong></a>
          <a class="summary-card students-link" routerLink="/school/fees"><span>Fee management</span><strong>Manage invoices →</strong></a>
          <a class="summary-card students-link" routerLink="/school/billing"><span>Subscription &amp; pricing</span><strong>View plan details →</strong></a>
        </section>
      }

      @if (canManageMembers) {
        <section class="settings-card members-card">
          <div class="settings-heading"><div><p class="eyebrow">SCHOOL ACCESS</p><h2>Members and finance roles</h2></div><span class="preview-pill">{{ members.length }} members</span></div>
          <div class="member-list">@for (member of members; track member.user.id) { <article><div><strong>{{ member.user.firstName }} {{ member.user.lastName }}</strong><small>{{ member.user.email }}</small></div><span>{{ member.role.displayName }} · {{ member.status }}</span></article> }</div>
          <form (ngSubmit)="addMember()">
            <h3>Add a school member</h3>
            <p class="field-hint">Finance Clerks can manage fee records and request refunds. A School Admin must approve each request from a different account.</p>
            <label>Email<input class="form-control" type="email" name="memberEmail" required maxlength="320" [(ngModel)]="memberForm.email" /></label>
            <div class="settings-row"><label>First name<input class="form-control" name="memberFirstName" required maxlength="100" [(ngModel)]="memberForm.firstName" /></label><label>Last name<input class="form-control" name="memberLastName" required maxlength="100" [(ngModel)]="memberForm.lastName" /></label></div>
            <label>School role<select class="form-select" name="memberRole" [(ngModel)]="memberForm.roleCode"><option value="FINANCE_CLERK">Finance Clerk</option><option value="SCHOOL_ADMIN">School Admin</option></select></label>
            <label>Initial password <span class="field-hint">Required for a new account; existing accounts keep their current password.</span><input class="form-control" type="password" name="memberPassword" minlength="12" maxlength="128" [(ngModel)]="memberForm.initialPassword" autocomplete="new-password" /></label>
            @if (memberSuccess) { <p class="success-message" role="status">{{ memberSuccess }}</p> }
            <button class="btn btn-primary" type="submit" [disabled]="memberSaving">{{ memberSaving ? 'Adding…' : 'Add member' }}</button>
          </form>
        </section>
      }

      @if (settings) {
        <section class="settings-card">
          <div class="settings-heading">
            <div><p class="eyebrow">White-label settings</p><h2>School appearance</h2></div>
            <span class="preview-pill">Live preview</span>
          </div>
          <form (ngSubmit)="saveBranding()">
            <label for="school-logo">School logo</label>
            <div class="logo-upload-row">
              @if (settings.logoUrl) { <img class="logo-preview" [src]="settings.logoUrl" [alt]="school?.name + ' logo'" /> }
              <input id="school-logo" class="form-control" type="file" accept="image/png,image/jpeg,image/webp" (change)="uploadLogo($event)" />
            </div>
            <p class="field-hint">PNG, JPEG, or WebP. Maximum 3 MB and 4096 × 4096 pixels.</p>
            <label for="browser-title">Browser title</label>
            <input id="browser-title" class="form-control" name="browserTitle" maxlength="160" [(ngModel)]="settings.browserTitle" (input)="preview()" />
            <div class="color-grid">
              <label>Primary<input class="form-control form-control-color" type="color" name="primaryColor" [(ngModel)]="settings.primaryColor" (input)="preview()" /></label>
              <label>Secondary<input class="form-control form-control-color" type="color" name="secondaryColor" [(ngModel)]="settings.secondaryColor" (input)="preview()" /></label>
              <label>Accent<input class="form-control form-control-color" type="color" name="accentColor" [(ngModel)]="settings.accentColor" (input)="preview()" /></label>
            </div>
            <div class="settings-row">
              <label>Theme<select class="form-select" name="themeMode" [(ngModel)]="settings.themeMode" (change)="preview()"><option value="LIGHT">Light</option><option value="DARK">Dark</option></select></label>
              <label>Default language<select class="form-select" name="defaultLanguage" [(ngModel)]="settings.defaultLanguage"><option value="EN">English</option><option value="HI">हिन्दी</option></select></label>
            </div>
            <div class="preview-swatch"><span>Sample school card</span><strong>{{ school?.name }}</strong></div>
            @if (saved) { <p class="success-message" role="status">Branding saved.</p> }
            <button class="btn btn-primary" type="submit" [disabled]="saving">{{ saving ? 'Saving…' : 'Save branding' }}</button>
          </form>
        </section>
      }
    </main>
  `,
  styles: [`
    .admin-shell { min-height:100%; padding:clamp(1.25rem,4vw,3rem); background:var(--ss-background); color:var(--ss-ink); }
    .admin-header,.settings-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
    .admin-header { margin:0 auto 2rem; max-width:70rem; }
    h1,h2 { margin:0; font-weight:800; }
    h1 { font-size:clamp(1.5rem,3vw,2.2rem); }
    h2 { font-size:1.35rem; }
    .eyebrow { margin:0 0 .45rem; color:var(--ss-secondary); font-size:.72rem; font-weight:800; letter-spacing:.12em; text-transform:uppercase; }
    .summary-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(12rem,1fr)); gap:1rem; max-width:70rem; margin:0 auto 1.5rem; }
    .summary-card,.settings-card { border:1px solid rgba(100,116,139,.16); border-radius:1.1rem; background:var(--ss-header); box-shadow:0 .8rem 2.4rem rgba(15,23,42,.05); }
    .summary-card { padding:1.25rem; display:grid; gap:.8rem; }
    .students-link { color:inherit; text-decoration:none; border-color:color-mix(in srgb,var(--ss-primary) 25%,transparent); }
    .students-link strong { color:var(--ss-primary); }
    .summary-card span { color:var(--ss-muted); font-size:.85rem; }
    .summary-card strong { font-size:1.15rem; }
    .settings-card { max-width:70rem; margin:0 auto; padding:clamp(1.2rem,3vw,2rem); }
    .members-card { margin-bottom:1.5rem; }
    .member-list { display:grid; gap:.6rem; margin-top:1rem; }
    .member-list article { display:flex; justify-content:space-between; align-items:center; gap:1rem; padding:.85rem 1rem; border:1px solid rgba(100,116,139,.16); border-radius:.75rem; }
    .member-list article div { display:grid; gap:.2rem; }
    .member-list small,.member-list article>span { color:var(--ss-muted); font-size:.82rem; }
    .members-card h3 { margin:1.4rem 0 .3rem; font-size:1rem; font-weight:750; }
    .preview-pill { border-radius:999px; padding:.4rem .75rem; color:var(--ss-secondary); background:color-mix(in srgb,var(--ss-secondary) 12%,transparent); font-size:.75rem; font-weight:750; }
    form { max-width:42rem; margin-top:1.5rem; }
    label { display:grid; gap:.4rem; margin-bottom:1rem; font-size:.88rem; font-weight:650; }
    .logo-upload-row { display:flex; align-items:center; gap:1rem; margin-bottom:.3rem; }
    .logo-preview { width:5rem; height:5rem; object-fit:contain; border-radius:.7rem; background:#fff; padding:.35rem; }
    .field-hint { color:var(--ss-muted); font-size:.8rem; }
    .color-grid { display:grid; grid-template-columns:repeat(3,1fr); gap:1rem; margin-top:1rem; }
    .form-control-color { width:100%; height:2.8rem; }
    .settings-row { display:grid; grid-template-columns:1fr 1fr; gap:1rem; }
    .preview-swatch { display:grid; gap:.5rem; margin:1rem 0; padding:1.2rem; border-radius:.9rem; background:var(--ss-primary); color:var(--ss-primary-contrast); }
    .preview-swatch span { opacity:.82; font-size:.82rem; }
    .success-message { color:#168b55; }
    @media (max-width:520px) { .color-grid { grid-template-columns:1fr; gap:0; } .settings-row { grid-template-columns:1fr; gap:0; } }
  `],
})
export class SchoolDashboardPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly branding = inject(TenantBrandingService);
  school: SchoolDashboardData['school'] | null = null;
  role = '';
  enabledModules: string[] = [];
  canManageMembers = false;
  members: SchoolMemberRow[] = [];
  memberForm = { email: '', firstName: '', lastName: '', roleCode: 'FINANCE_CLERK', initialPassword: '' };
  memberSaving = false;
  memberSuccess = '';
  settings: SchoolBrandingData | null = null;
  loading = true;
  saving = false;
  saved = false;
  error = '';

  async ngOnInit(): Promise<void> {
    try {
      const dashboard = await firstValueFrom(this.http.get<SchoolDashboardData>('/api/v1/school/dashboard'));
      this.school = dashboard.school;
      this.role = dashboard.role;
      this.enabledModules = dashboard.enabledModules;
      if (dashboard.permissions.includes('school:branding:read')) {
        this.settings = await firstValueFrom(this.http.get<SchoolBrandingData>('/api/v1/school/branding'));
      }
      this.canManageMembers = dashboard.permissions.includes('school:members:manage');
      if (this.canManageMembers) await this.loadMembers();
      this.preview();
    } catch {
      this.error = 'The school workspace could not be loaded for this domain.';
    } finally {
      this.loading = false;
    }
  }

  async loadMembers(): Promise<void> {
    const response = await firstValueFrom(this.http.get<{ items: SchoolMemberRow[] }>('/api/v1/school/members'));
    this.members = response.items;
  }

  async addMember(): Promise<void> {
    this.memberSaving = true;
    this.memberSuccess = '';
    this.error = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/members', this.memberForm));
      this.memberForm = { email: '', firstName: '', lastName: '', roleCode: 'FINANCE_CLERK', initialPassword: '' };
      await this.loadMembers();
      this.memberSuccess = 'School member added. Share any new account password securely.';
    } catch (error: unknown) {
      this.error = this.memberApiMessage(error) ?? 'The school member could not be added.';
    } finally {
      this.memberSaving = false;
    }
  }

  private memberApiMessage(error: unknown): string | null {
    if (typeof error !== 'object' || error === null || !('error' in error)) return null;
    const body = error.error;
    return typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string' ? body.message : null;
  }

  preview(): void {
    if (!this.settings) return;
    this.branding.apply({
      schoolName: this.school?.name,
      browserTitle: this.settings.browserTitle,
      logoUrl: this.settings.logoUrl,
      faviconUrl: this.settings.faviconUrl,
      primaryColor: this.settings.primaryColor,
      secondaryColor: this.settings.secondaryColor,
      accentColor: this.settings.accentColor,
      backgroundColor: this.settings.backgroundColor,
      headerColor: this.settings.headerColor,
      sidebarColor: this.settings.sidebarColor,
      themeMode: this.settings.themeMode === 'DARK' ? 'dark' : 'light',
      defaultLanguage: this.settings.defaultLanguage === 'HI' ? 'hi' : 'en',
    });
  }

  async uploadLogo(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file || !this.settings) return;
    this.saving = true;
    this.saved = false;
    this.error = '';
    try {
      const data = new FormData();
      data.append('file', file);
      const result = await firstValueFrom(this.http.post<{ objectKey: string; url: string }>('/api/v1/school/branding/logo', data));
      this.settings.logoUrl = result.url;
      this.preview();
      this.saved = true;
    } catch {
      this.error = 'Logo upload failed. Use a PNG, JPEG, or WebP image up to 3 MB.';
    } finally {
      this.saving = false;
      input.value = '';
    }
  }

  async saveBranding(): Promise<void> {
    if (!this.settings) return;
    this.saving = true;
    this.saved = false;
    this.error = '';
    try {
      this.settings = await firstValueFrom(
        this.http.patch<SchoolBrandingData>('/api/v1/school/branding', this.settings),
      );
      this.preview();
      this.saved = true;
    } catch {
      this.error = 'Branding could not be saved. Check your school permissions and try again.';
    } finally {
      this.saving = false;
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }
}

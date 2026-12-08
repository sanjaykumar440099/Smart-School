import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

interface PlatformStats {
  totalSchools: number;
  activeSchools: number;
  provisioning: number;
  failedProvisioning: number;
}

interface SchoolSummary {
  id: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
  domains: { hostname: string; isPrimary: boolean; verifiedAt: string | null }[];
  subscription: { status: string; nextRenewalAt: string | null; plan: { name: string } } | null;
}

interface RegistrationResult {
  schoolId: string;
  provisioningJobId: string;
  status: string;
  domainVerification?: {
    recordName: string;
    recordType: 'TXT';
    recordValue: string;
  };
}

@Component({
  selector: 'app-platform-dashboard-page',
  imports: [FormsModule, RouterLink],
  template: `
    <main class="platform-shell">
      <header class="platform-header">
        <div><p class="eyebrow">Smart School platform</p><h1>Super Admin</h1></div>
        <div class="header-actions"><a class="btn btn-outline-primary" routerLink="/platform/billing">Plans &amp; revenue</a><button class="btn btn-outline-secondary" (click)="logout()">Sign out</button></div>
      </header>

      @if (error) { <p class="alert alert-danger" role="alert">{{ error }}</p> }
      @if (stats) {
        <section class="stats-grid" aria-label="Platform overview">
          <article><span>Registered schools</span><strong>{{ stats.totalSchools }}</strong></article>
          <article><span>Active schools</span><strong>{{ stats.activeSchools }}</strong></article>
          <article><span>Provisioning</span><strong>{{ stats.provisioning }}</strong></article>
          <article><span>Provisioning issues</span><strong>{{ stats.failedProvisioning }}</strong></article>
        </section>
      }

      <section class="content-grid">
        <article class="panel schools-panel">
          <div class="panel-heading"><div><p class="eyebrow">Platform administration</p><h2>Schools</h2></div><button class="btn btn-sm btn-outline-primary" (click)="load()">Refresh</button></div>
          @if (!schools.length) { <p class="muted">No schools have been registered yet.</p> }
          @for (school of schools; track school.id) {
            <div class="school-row">
              <div><strong>{{ school.name }}</strong><span>{{ school.domains[0]?.hostname ?? school.slug }}</span></div>
              <span class="status-chip" [class.active]="school.status === 'ACTIVE'">{{ school.status }}</span>
            </div>
          }
        </article>

        <article class="panel registration-panel">
          <p class="eyebrow">Onboarding</p><h2>Register a school</h2>
          <form (ngSubmit)="registerSchool()">
            <label>School name<input class="form-control" name="name" required maxlength="160" [(ngModel)]="form.name" /></label>
            <div class="form-row">
              <label>Subdomain<input class="form-control" name="slug" required pattern="[a-z0-9-]+" [(ngModel)]="form.slug" /></label>
              <label>School hostname<input class="form-control" name="hostname" required [(ngModel)]="form.hostname" placeholder="school.example.in" /></label>
            </div>
            <div class="form-row">
              <label>Admin first name<input class="form-control" name="adminFirstName" required [(ngModel)]="form.adminFirstName" /></label>
              <label>Admin last name<input class="form-control" name="adminLastName" required [(ngModel)]="form.adminLastName" /></label>
            </div>
            <label>School admin email<input class="form-control" name="adminEmail" type="email" required [(ngModel)]="form.adminEmail" /></label>
            <label>Initial password <span class="muted">(16 characters minimum)</span><input class="form-control" name="adminInitialPassword" type="password" minlength="16" required [(ngModel)]="form.adminInitialPassword" /></label>
            <button class="btn btn-primary" type="submit" [disabled]="saving">{{ saving ? 'Registering…' : 'Register and provision database' }}</button>
          </form>
          @if (registration) {
            <div class="result-card" role="status">
              <strong>School registered · {{ registration.status }}</strong>
              <span>Provisioning job: {{ registration.provisioningJobId }}</span>
              @if (registration.domainVerification) {
                <p>Add this DNS record to prove control of the school domain.</p>
                <code>{{ registration.domainVerification.recordName }} TXT {{ registration.domainVerification.recordValue }}</code>
              }
            </div>
          }
        </article>
      </section>
    </main>
  `,
  styles: [`
    .platform-shell { min-height:100%; padding:clamp(1rem,4vw,3rem); background:var(--ss-background); color:var(--ss-ink); }
    .platform-header,.panel-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
    .header-actions { display:flex; gap:.5rem; }
    .platform-header { max-width:78rem; margin:0 auto 1.5rem; }
    h1,h2 { margin:0; font-weight:800; }
    h1 { font-size:clamp(1.5rem,3vw,2.2rem); } h2 { font-size:1.3rem; }
    .eyebrow { margin:0 0 .4rem; color:var(--ss-secondary); font-size:.72rem; font-weight:800; letter-spacing:.12em; text-transform:uppercase; }
    .stats-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(10rem,1fr)); gap:.85rem; max-width:78rem; margin:0 auto 1rem; }
    .stats-grid article,.panel { border:1px solid rgba(100,116,139,.15); border-radius:1rem; background:var(--ss-header); box-shadow:0 .8rem 2.4rem rgba(15,23,42,.05); }
    .stats-grid article { padding:1rem 1.15rem; display:grid; gap:.65rem; }
    .stats-grid span,.muted { color:var(--ss-muted); font-size:.84rem; }
    .stats-grid strong { font-size:1.5rem; }
    .content-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(20rem,.9fr); gap:1rem; max-width:78rem; margin:auto; align-items:start; }
    .panel { padding:clamp(1rem,2.5vw,1.5rem); }
    .school-row { display:flex; align-items:center; justify-content:space-between; gap:.8rem; padding:1rem 0; border-bottom:1px solid rgba(100,116,139,.12); }
    .school-row div { display:grid; gap:.3rem; } .school-row span { color:var(--ss-muted); font-size:.82rem; }
    .status-chip { white-space:nowrap; border-radius:999px; padding:.3rem .6rem; background:#f1f3f6; color:#4b5563; font-size:.7rem; font-weight:750; }
    .status-chip.active { background:#e8f7ee; color:#18794e; }
    form { display:grid; gap:.75rem; margin-top:1.2rem; }
    label { display:grid; gap:.35rem; font-size:.8rem; font-weight:650; }
    .form-control { min-width:0; padding:.65rem .7rem; }
    .form-row { display:grid; grid-template-columns:1fr 1fr; gap:.7rem; }
    .btn-primary { background:var(--ss-primary); border-color:var(--ss-primary); }
    .result-card { display:grid; gap:.55rem; margin-top:1rem; padding:1rem; border-radius:.8rem; background:color-mix(in srgb,var(--ss-secondary) 9%,var(--ss-header)); font-size:.85rem; }
    .result-card code { overflow-wrap:anywhere; color:var(--ss-ink); }
    @media(max-width:800px) { .content-grid { grid-template-columns:1fr; } }
    @media(max-width:480px) { .form-row { grid-template-columns:1fr; } }
  `],
})
export class PlatformDashboardPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  stats: PlatformStats | null = null;
  schools: SchoolSummary[] = [];
  registration: RegistrationResult | null = null;
  saving = false;
  error = '';
  form = {
    name: '',
    slug: '',
    hostname: '',
    adminFirstName: '',
    adminLastName: '',
    adminEmail: '',
    adminInitialPassword: '',
  };

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.error = '';
    try {
      const [stats, schoolList] = await Promise.all([
        firstValueFrom(this.http.get<PlatformStats>('/api/v1/platform/dashboard')),
        firstValueFrom(this.http.get<{ items: SchoolSummary[] }>('/api/v1/platform/schools')),
      ]);
      this.stats = stats;
      this.schools = schoolList.items;
    } catch {
      this.error = 'Platform information could not be loaded.';
    }
  }

  async registerSchool(): Promise<void> {
    this.saving = true;
    this.error = '';
    this.registration = null;
    try {
      this.registration = await firstValueFrom(
        this.http.post<RegistrationResult>('/api/v1/platform/schools', this.form, {
          headers: { 'Idempotency-Key': crypto.randomUUID() },
        }),
      );
      this.form.adminInitialPassword = '';
      await this.load();
    } catch {
      this.error = 'School registration failed. Check the hostname, slug, admin email and password.';
    } finally {
      this.saving = false;
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/platform/login');
  }
}

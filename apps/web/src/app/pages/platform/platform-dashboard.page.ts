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
    <main class="platform-layout">
      <aside class="platform-sidebar">
        <a class="platform-brand" routerLink="/platform/dashboard"><span class="platform-mark" aria-hidden="true">S</span><span><strong>Smart School</strong><small>Platform Console</small></span></a>
        <p class="nav-heading">PLATFORM</p>
        <nav aria-label="Platform navigation">
          <a href="#platform-top" class="selected"><span aria-hidden="true">⌂</span> Dashboard</a>
          <a href="#platform-schools"><span aria-hidden="true">▦</span> Schools</a>
          <a routerLink="/platform/billing"><span aria-hidden="true">₹</span> Plans &amp; revenue</a>
        </nav>
        <button class="sidebar-signout" (click)="logout()"><span aria-hidden="true">↪</span> Sign out</button>
      </aside>

      <section class="platform-main">
        <header class="platform-header" id="platform-top">
          <div><p class="eyebrow">Smart School platform</p><h1>Super Admin Dashboard</h1><small>Manage schools and platform activity</small></div>
          <div class="admin-identity"><span>SA</span><strong>Super Admin</strong></div>
        </header>
        <div class="platform-content">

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
        <article class="panel schools-panel" id="platform-schools">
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
        </div>
      </section>
    </main>
  `,
  styles: [`
    .platform-layout { min-height:100vh; display:grid; grid-template-columns:238px minmax(0,1fr); background:#f4f6fb; color:#142344; }
    .platform-sidebar { position:sticky; top:0; height:100vh; display:flex; flex-direction:column; padding:1.1rem .85rem .8rem; background:#082e66; color:#edf4ff; }
    .platform-brand { display:flex; align-items:center; gap:.65rem; min-height:3.2rem; padding:.2rem .3rem 1.25rem; color:#fff; text-decoration:none; }
    .platform-mark { width:2.5rem; height:2.5rem; display:grid; place-items:center; border-radius:.75rem; background:#d9e8ff; color:#144484; font-size:1.2rem; font-weight:850; }
    .platform-brand strong,.platform-brand small { display:block; }
    .platform-brand strong { font-size:.88rem; font-weight:750; }
    .platform-brand small { margin-top:.15rem; color:#9db9e2; font-size:.66rem; }
    .nav-heading { margin:.35rem .65rem .55rem; color:#89aad9; font-size:.62rem; font-weight:800; letter-spacing:.14em; }
    .platform-sidebar nav { display:grid; gap:.25rem; }
    .platform-sidebar nav a { min-height:2.45rem; display:flex; align-items:center; gap:.7rem; padding:0 .7rem; border-radius:.55rem; color:#c4d6f1; text-decoration:none; font-size:.76rem; }
    .platform-sidebar nav a>span { width:1.15rem; color:#b4cef1; text-align:center; font-size:.95rem; }
    .platform-sidebar nav a:hover,.platform-sidebar nav a.selected { background:#1c68c8; color:#fff; font-weight:750; }
    .sidebar-signout { min-height:2.7rem; display:flex; align-items:center; gap:.7rem; margin-top:auto; padding:.5rem .65rem .1rem; border:0; border-top:1px solid #285084; background:transparent; color:#e8f2ff; text-align:left; font:inherit; font-size:.76rem; cursor:pointer; }
    .platform-main { min-width:0; }
    .platform-header,.panel-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
    .platform-header { min-height:4.7rem; padding:.75rem clamp(1.2rem,3vw,2.8rem); border-bottom:1px solid #e7ebf3; background:#fff; }
    .platform-header small { display:block; margin-top:.2rem; color:#7887a0; font-size:.66rem; }
    .admin-identity { display:flex; align-items:center; gap:.5rem; color:#203654; font-size:.72rem; }
    .admin-identity span { width:2rem; height:2rem; display:grid; place-items:center; border-radius:50%; background:#163d78; color:#fff; font-size:.68rem; font-weight:800; }
    .platform-content { width:min(100%,1500px); margin:auto; padding:clamp(1.1rem,2.6vw,2.3rem); }
    h1,h2 { margin:0; font-weight:800; }
    h1 { font-size:1.1rem; } h2 { font-size:1.15rem; }
    .eyebrow { margin:0 0 .25rem; color:#2768bd; font-size:.64rem; font-weight:800; letter-spacing:.12em; text-transform:uppercase; }
    .stats-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:.8rem; margin:0 0 1rem; }
    .stats-grid article,.panel { border:1px solid #e4e9f2; border-radius:.85rem; background:#fff; box-shadow:0 .6rem 1.8rem rgba(19,43,84,.05); }
    .stats-grid article { min-height:5.5rem; padding:1rem; display:grid; align-content:center; gap:.45rem; }
    .stats-grid span,.muted { color:#75839a; font-size:.72rem; }
    .stats-grid strong { color:#142c50; font-size:1.45rem; }
    .content-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(20rem,.9fr); gap:1rem; align-items:start; }
    .panel { padding:clamp(1rem,2.5vw,1.5rem); }
    .school-row { display:flex; align-items:center; justify-content:space-between; gap:.8rem; padding:1rem 0; border-bottom:1px solid rgba(100,116,139,.12); }
    .school-row div { display:grid; gap:.3rem; } .school-row span { color:var(--ss-muted); font-size:.82rem; }
    .status-chip { white-space:nowrap; border-radius:999px; padding:.3rem .6rem; background:#f1f3f6; color:#4b5563; font-size:.7rem; font-weight:750; }
    .status-chip.active { background:#e8f7ee; color:#18794e; }
    form { display:grid; gap:.75rem; margin-top:1.2rem; }
    label { display:grid; gap:.35rem; font-size:.8rem; font-weight:650; }
    .form-control { min-width:0; padding:.65rem .7rem; }
    .form-row { display:grid; grid-template-columns:1fr 1fr; gap:.7rem; }
    .btn-primary { background:#1464c5; border-color:#1464c5; }
    .result-card { display:grid; gap:.55rem; margin-top:1rem; padding:1rem; border-radius:.8rem; background:color-mix(in srgb,var(--ss-secondary) 9%,var(--ss-header)); font-size:.85rem; }
    .result-card code { overflow-wrap:anywhere; color:var(--ss-ink); }
    @media(max-width:1000px) { .stats-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } .content-grid { grid-template-columns:1fr; } }
    @media(max-width:850px) { .platform-layout { grid-template-columns:1fr; } .platform-sidebar { position:static; height:auto; padding:.7rem .85rem; } .platform-brand { min-height:2.6rem; padding:0 .2rem .65rem; } .platform-mark { width:2rem; height:2rem; } .nav-heading { display:none; } .platform-sidebar nav { display:flex; gap:.25rem; overflow-x:auto; } .platform-sidebar nav a { min-height:2.2rem; flex:0 0 auto; white-space:nowrap; } .sidebar-signout { position:absolute; top:.78rem; right:.8rem; min-height:2rem; margin:0; padding:.25rem .45rem; border:1px solid #285084; border-radius:.5rem; } }
    @media(max-width:560px) { .platform-content { padding:1rem .8rem; } .stats-grid { gap:.55rem; } .stats-grid article { padding:.75rem; } .stats-grid span { font-size:.65rem; } .stats-grid strong { font-size:1.2rem; } .form-row { grid-template-columns:1fr; } }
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

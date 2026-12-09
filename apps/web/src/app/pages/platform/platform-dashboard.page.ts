import { DatePipe, DOCUMENT } from '@angular/common';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom, TimeoutError } from 'rxjs';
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

interface SchoolGrowthBar {
  key: string;
  label: string;
  value: number;
  height: number;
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

const SIDEBAR_STORAGE_KEY = 'smart-school.platform-sidebar-collapsed';

@Component({
  selector: 'app-platform-dashboard-page',
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <main class="platform-layout d-flex" [class.sidebar-collapsed]="sidebarCollapsed">
      <aside class="platform-sidebar" aria-label="Platform navigation">
        <div class="sidebar-top">
          <a class="platform-brand" routerLink="/platform/dashboard" aria-label="Smart School platform dashboard">
            <span class="platform-mark" aria-hidden="true"><i class="bi bi-book-half"></i><i class="bi bi-stars brand-sparkle"></i></span>
            <span class="brand-copy"><strong>Smart <em>School</em></strong><small>SUPER ADMIN</small></span>
          </a>
        </div>
        <div class="sidebar-profile"><span class="profile-avatar">SA</span><span class="profile-copy"><strong>Super Admin</strong><small>Platform owner</small></span><i class="bi bi-chevron-down" aria-hidden="true"></i></div>
        <div class="sidebar-group">
          <p class="nav-caption">WORKSPACE</p>
          <nav id="platform-nav">
            <a class="nav-link active" href="#platform-dashboard" title="Dashboard"><span class="nav-icon"><i class="bi bi-grid-1x2-fill" aria-hidden="true"></i></span><span class="nav-label">Dashboard</span></a>
            <a class="nav-link" href="#platform-schools" title="Schools"><span class="nav-icon"><i class="bi bi-buildings-fill" aria-hidden="true"></i></span><span class="nav-label">Schools</span><span class="nav-count">{{ stats?.totalSchools ?? schools.length }}</span></a>
            <a class="nav-link" routerLink="/platform/billing" title="Plans and revenue"><span class="nav-icon"><i class="bi bi-cash-coin" aria-hidden="true"></i></span><span class="nav-label">Plans &amp; revenue</span></a>
            <a class="nav-link" href="#platform-health" title="Platform health"><span class="nav-icon"><i class="bi bi-activity" aria-hidden="true"></i></span><span class="nav-label">Platform health</span></a>
            <a class="nav-link" href="#platform-subscriptions" title="Subscriptions"><span class="nav-icon"><i class="bi bi-pie-chart-fill" aria-hidden="true"></i></span><span class="nav-label">Subscriptions</span></a>
          </nav>
        </div>
        <div class="sidebar-bottom">
          <div class="sidebar-footnote"><i class="bi bi-shield-check footnote-mark" aria-hidden="true"></i><span class="nav-label">Platform control center</span></div>
          <button class="sidebar-signout" type="button" (click)="logout()" title="Sign out"><span class="nav-icon"><i class="bi bi-box-arrow-right" aria-hidden="true"></i></span><span class="nav-label">Sign out</span></button>
        </div>
      </aside>

      <section class="platform-main">
        <header class="topbar" id="platform-dashboard">
          <h1 class="visually-hidden">Super Admin Dashboard</h1>
          <div class="topbar-start">
            <button class="sidebar-toggle" type="button" (click)="toggleSidebar()" [attr.aria-expanded]="!sidebarCollapsed" aria-controls="platform-nav" [attr.aria-label]="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'" [title]="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'"><i class="bi bi-list" aria-hidden="true"></i></button>
            <label class="global-search"><i class="bi bi-search" aria-hidden="true"></i><input type="search" name="schoolSearch" [(ngModel)]="schoolSearch" [ngModelOptions]="{standalone: true}" placeholder="Search schools..." aria-label="Search schools" /></label>
          </div>
          <div class="topbar-end">
            <a class="notification-button" href="#platform-health" [attr.aria-label]="'Platform alerts: ' + (stats?.failedProvisioning ?? 0) + ' provisioning issues'"><i class="bi bi-bell" aria-hidden="true"></i>@if ((stats?.failedProvisioning ?? 0) > 0) { <span class="notification-indicator"></span> }</a>
            <span class="topbar-separator" aria-hidden="true"></span>
            <span class="period-chip"><i class="bi bi-calendar3" aria-hidden="true"></i> Last 6 months</span>
            <div class="topbar-user"><span class="user-avatar">SA</span><span><strong>Super Admin</strong><small>Platform owner</small></span><i class="bi bi-chevron-down user-menu-mark" aria-hidden="true"></i></div>
          </div>
        </header>

        <div class="page-content container-fluid">
          @if (error && stats) { <p class="error-banner" role="alert"><i class="bi bi-exclamation-circle-fill" aria-hidden="true"></i><span>{{ error }}</span><button type="button" aria-label="Dismiss error" (click)="error = ''"><i class="bi bi-x-lg" aria-hidden="true"></i></button></p> }
          <section class="welcome-row">
            <div><p class="eyebrow">SMART SCHOOL NETWORK</p><h2>Dashboard overview</h2><p>Welcome back, Admin. Here&#8217;s what&#8217;s happening across your schools.</p></div>
            <a class="primary-action" href="#platform-registration"><i class="bi bi-plus-lg" aria-hidden="true"></i> Register a school</a>
          </section>

          @if (stats; as overview) {
            <section class="stats-grid row g-3" aria-label="Platform overview">
              <div class="col-12 col-sm-6 col-xl-3"><article class="stat-card schools-stat"><span class="stat-icon"><i class="bi bi-buildings-fill" aria-hidden="true"></i></span><div><small>Total schools</small><strong>{{ overview.totalSchools }}</strong><span class="stat-caption">Across the Smart School network</span></div></article></div>
              <div class="col-12 col-sm-6 col-xl-3"><article class="stat-card active-stat"><span class="stat-icon"><i class="bi bi-check-circle-fill" aria-hidden="true"></i></span><div><small>Active schools</small><strong>{{ overview.activeSchools }}</strong><span class="stat-caption">Ready for school operations</span></div></article></div>
              <div class="col-12 col-sm-6 col-xl-3"><article class="stat-card provisioning-stat"><span class="stat-icon"><i class="bi bi-arrow-repeat" aria-hidden="true"></i></span><div><small>Onboarding</small><strong>{{ overview.provisioning }}</strong><span class="stat-caption">School setup in progress</span></div></article></div>
              <div class="col-12 col-sm-6 col-xl-3"><article class="stat-card issue-stat"><span class="stat-icon"><i class="bi bi-exclamation-triangle-fill" aria-hidden="true"></i></span><div><small>Needs attention</small><strong>{{ overview.failedProvisioning }}</strong><span class="stat-caption">Provisioning issues to review</span></div></article></div>
            </section>
          } @else if (loading) { <section class="loading-card" role="status"><span class="loading-spinner" aria-hidden="true"></span>Loading platform overview&#8230;</section> }
          @else { <section class="load-error" role="alert"><i class="bi bi-cloud-slash-fill" aria-hidden="true"></i><div><strong>Platform overview unavailable</strong><span>{{ error || 'The dashboard data could not be loaded.' }}</span></div><button class="btn btn-sm btn-outline-primary" type="button" (click)="load()">Retry <i class="bi bi-arrow-clockwise" aria-hidden="true"></i></button></section> }

          <section class="dashboard-grid row g-3" aria-label="School network overview">
            <article class="surface growth-panel col-12 col-xl-5">
              <header class="panel-heading"><div><p class="eyebrow">SCHOOL GROWTH</p><h3>New school registrations</h3></div><span class="period-chip">Last 6 months <i class="bi bi-chevron-down" aria-hidden="true"></i></span></header>
              <div class="chart-summary"><strong>{{ newSchoolsInPeriod }}</strong><span>schools registered in this period</span></div>
              <div class="bar-chart" role="img" aria-label="School registrations by month for the last six months">
                @for (bar of schoolGrowth; track bar.key) { <div class="chart-column"><span class="bar-value">{{ bar.value }}</span><div class="bar-track"><span class="bar-fill" [style.height.%]="bar.height"></span></div><small>{{ bar.label }}</small></div> }
              </div>
              <div class="chart-footnote"><span class="chart-legend-dot"></span>Schools created by month <span class="chart-footnote-note">Based on platform registration dates</span></div>
            </article>
            <article class="surface recent-panel col-12 col-xl-4">
              <header class="panel-heading"><div><p class="eyebrow">LATEST ONBOARDING</p><h3>Recent schools</h3></div><a href="#platform-schools" class="text-link">View all <i class="bi bi-arrow-right" aria-hidden="true"></i></a></header>
              @if (recentSchools.length) { <div class="recent-list">@for (school of recentSchools; track school.id) { <article class="recent-school"><span class="school-avatar">{{ school.name.slice(0, 1).toUpperCase() }}</span><span class="recent-school-info"><strong>{{ school.name }}</strong><small>{{ school.domains[0]?.hostname ?? school.slug }}</small></span><span class="status-chip" [class.active]="school.status === 'ACTIVE'">{{ school.status }}</span></article> }</div> }
              @else { <div class="empty-recent"><i class="bi bi-buildings" aria-hidden="true"></i><strong>No schools yet</strong><small>Registered schools will appear here.</small></div> }
            </article>
            <aside class="network-card col-12 col-xl-3">
              <p class="network-kicker">LEARN &#183; GROW &#183; EXCEL</p><h3>Smart School</h3><p>One connected platform for every school.</p>
              <a href="#platform-registration" class="network-action">Explore the platform <i class="bi bi-arrow-right" aria-hidden="true"></i></a>
              <img class="campus-art" src="/assets/images/super-admin-campus-reference.png" alt="" />
            </aside>
          </section>

          <section class="insights-grid row g-3" aria-label="Platform insights">
            <article class="surface health-panel col-12 col-xl-4" id="platform-health">
              <header class="panel-heading"><div><p class="eyebrow">NETWORK STATUS</p><h3>Platform health</h3></div><span class="text-success"><i class="bi bi-activity" aria-hidden="true"></i></span></header>
              <div class="health-list">
                <div class="health-row"><div><span>Active schools</span><strong>{{ stats?.activeSchools ?? 0 }}</strong></div><div class="health-track"><span class="health-active" [style.width.%]="activeSchoolPercent"></span></div></div>
                <div class="health-row"><div><span>Onboarding</span><strong>{{ stats?.provisioning ?? 0 }}</strong></div><div class="health-track"><span class="health-pending" [style.width.%]="provisioningPercent"></span></div></div>
                <div class="health-row"><div><span>Needs attention</span><strong>{{ stats?.failedProvisioning ?? 0 }}</strong></div><div class="health-track"><span class="health-issues" [style.width.%]="issuePercent"></span></div></div>
              </div>
            </article>
            <article class="surface subscription-panel col-12 col-xl-4" id="platform-subscriptions">
              <header class="panel-heading"><div><p class="eyebrow">BILLING SNAPSHOT</p><h3>Subscription summary</h3></div><a class="text-link" routerLink="/platform/billing">View billing <i class="bi bi-arrow-right" aria-hidden="true"></i></a></header>
              <div class="subscription-content"><div class="subscription-donut" [style.background]="subscriptionDonut"><span>{{ schools.length }}</span><small>schools</small></div><ul class="subscription-legend"><li><i class="legend-active"></i><span>Active</span><strong>{{ subscriptionCounts.active }}</strong></li><li><i class="legend-pending"></i><span>Pending</span><strong>{{ subscriptionCounts.pending }}</strong></li><li><i class="legend-other"></i><span>Other / none</span><strong>{{ subscriptionCounts.other }}</strong></li></ul></div>
            </article>
            <article class="surface quick-actions-panel col-12 col-xl-4">
              <header class="panel-heading"><div><p class="eyebrow">SHORTCUTS</p><h3>Quick actions</h3></div></header>
              <div class="quick-actions">
                <a class="quick-action add-action" href="#platform-registration"><i class="bi bi-building-add" aria-hidden="true"></i><span>Add school</span></a>
                <a class="quick-action directory-action" href="#platform-schools"><i class="bi bi-card-list" aria-hidden="true"></i><span>Schools</span></a>
                <a class="quick-action billing-action" routerLink="/platform/billing"><i class="bi bi-cash-stack" aria-hidden="true"></i><span>Billing</span></a>
                <button class="quick-action refresh-action" type="button" (click)="load()" [disabled]="loading"><i class="bi bi-arrow-clockwise" aria-hidden="true"></i><span>Refresh</span></button>
              </div>
            </article>
          </section>

          <section class="management-grid row g-3" id="platform-schools">
            <article class="surface schools-panel col-12 col-xl-7">
              <header class="panel-heading"><div><p class="eyebrow">NETWORK DIRECTORY</p><h3>All schools</h3><small class="panel-subtitle small text-body-secondary">School accounts registered on the platform</small></div><button class="btn btn-sm btn-outline-primary" type="button" (click)="load()" [disabled]="loading">{{ loading ? 'Refreshing&#8230;' : 'Refresh' }} <i class="bi bi-arrow-clockwise" aria-hidden="true"></i></button></header>
              @if (!visibleSchools.length) { <div class="empty-directory d-flex flex-column align-items-center justify-content-center gap-2 py-4 text-center"><i class="bi bi-buildings text-primary" aria-hidden="true"></i><strong>{{ schools.length ? 'No matching schools' : 'No schools registered yet' }}</strong><small class="text-body-secondary">{{ schools.length ? 'Try another school name or subdomain.' : 'Register a school to start provisioning its workspace.' }}</small></div> }
              @else { <div class="school-directory d-grid mt-2">@for (school of visibleSchools; track school.id) { <article class="directory-row d-flex align-items-center gap-2 py-2 border-top"><span class="directory-avatar">{{ school.name.slice(0, 1).toUpperCase() }}</span><span class="directory-school flex-grow-1"><strong>{{ school.name }}</strong><small>{{ school.domains[0]?.hostname ?? school.slug }}</small></span><span class="directory-plan d-none d-lg-inline small text-secondary">{{ school.subscription?.plan?.name ?? 'No plan' }}</span><span class="status-chip" [class.active]="school.status === 'ACTIVE'">{{ school.status }}</span><time class="d-none d-lg-inline small text-secondary">{{ school.createdAt | date:'d MMM y':'UTC' }}</time></article> }</div> }
            </article>
            <article class="surface registration-panel col-12 col-xl-5" id="platform-registration">
              <div class="registration-heading d-flex align-items-center gap-2"><span class="registration-icon flex-shrink-0" aria-hidden="true"><i class="bi bi-plus-lg"></i></span><div><p class="eyebrow">SCHOOL ONBOARDING</p><h3>Register a school</h3></div></div>
              <p class="registration-intro">Create a school workspace and provision its isolated database.</p>
              <form class="d-grid gap-2" (ngSubmit)="registerSchool()">
                <label class="form-label small fw-semibold mb-0">School name<input class="form-control" name="name" required maxlength="160" [(ngModel)]="form.name" placeholder="e.g. Green Valley School" /></label>
                <div class="row g-2"><label class="col-12 col-md-6 form-label small fw-semibold mb-0">Subdomain<input class="form-control" name="slug" required pattern="[a-z0-9-]+" [(ngModel)]="form.slug" placeholder="green-valley" /></label><label class="col-12 col-md-6 form-label small fw-semibold mb-0">School hostname<input class="form-control" name="hostname" required [(ngModel)]="form.hostname" placeholder="school.example.in" /></label></div>
                <div class="row g-2"><label class="col-12 col-md-6 form-label small fw-semibold mb-0">Admin first name<input class="form-control" name="adminFirstName" required [(ngModel)]="form.adminFirstName" /></label><label class="col-12 col-md-6 form-label small fw-semibold mb-0">Admin last name<input class="form-control" name="adminLastName" required [(ngModel)]="form.adminLastName" /></label></div>
                <label class="form-label small fw-semibold mb-0">School admin email<input class="form-control" name="adminEmail" type="email" required [(ngModel)]="form.adminEmail" /></label>
                <label class="form-label small fw-semibold mb-0">Initial password <small class="fw-normal text-secondary">(16 characters minimum)</small><input class="form-control" name="adminInitialPassword" type="password" minlength="16" required [(ngModel)]="form.adminInitialPassword" autocomplete="new-password" /></label>
                <button class="submit-button" type="submit" [disabled]="saving">{{ saving ? 'Registering&#8230;' : 'Register and provision' }} <i class="bi bi-arrow-right" aria-hidden="true"></i></button>
              </form>
              @if (registration) { <div class="result-card alert alert-success small" role="status"><strong>School registration {{ registration.status.toLowerCase() }}</strong><span>Provisioning job: {{ registration.provisioningJobId }}</span>@if (registration.domainVerification) { <small>Add the DNS TXT record to verify the school domain.</small><code>{{ registration.domainVerification.recordName }} TXT {{ registration.domainVerification.recordValue }}</code> }</div> }
            </article>
          </section>
        </div>
      </section>
    </main>
  `,
  styles: [`
    :host { display:block; min-height:100vh; color:#122449; font-family:Poppins,system-ui,sans-serif; }
    .platform-layout { --rail-width:204px; min-height:100vh; background:#f2f5fc; }
    .platform-layout.sidebar-collapsed { --rail-width:72px; }
    .platform-sidebar { position:sticky; top:0; z-index:4; width:var(--rail-width); flex:0 0 var(--rail-width); height:100vh; display:flex; flex-direction:column; overflow:hidden; padding:1rem .7rem .75rem; background:linear-gradient(165deg,#0e2043 0%,#102b5b 65%,#173c79 100%); color:#eaf1ff; box-shadow:8px 0 30px #142d561a; transition:width .22s ease,flex-basis .22s ease; }
    .sidebar-top { display:flex; align-items:center; justify-content:center; padding:.2rem .15rem 1.1rem; }
    .platform-brand { min-width:0; display:flex; align-items:center; gap:.65rem; color:#fff; text-decoration:none; }
    .platform-mark { position:relative; width:2.35rem; height:2.35rem; flex:0 0 2.35rem; display:grid; place-items:center; border:1px solid #ffffff75; border-radius:.72rem; background:#ffffff13; color:#fff; }
    .platform-mark>.bi { font-size:1.65rem; line-height:1; }
    .brand-sparkle { position:absolute; top:.05rem; right:.12rem; color:#ffb529; font-size:0.77rem; }
    .brand-copy { min-width:0; display:grid; gap:.08rem; }
    .brand-copy strong { color:#fff; font-size:.92rem; font-weight:800; letter-spacing:-.04em; white-space:nowrap; }
    .brand-copy em { color:#ffb42d; font-style:normal; }
    .brand-copy small { color:#9cb2d7; font-size:0.66rem; font-weight:750; letter-spacing:.14em; }
    .sidebar-profile { min-width:0; display:flex; align-items:center; gap:.55rem; margin:0 .1rem 1.3rem; padding:.65rem .55rem; border:1px solid #ffffff19; border-radius:.75rem; background:#ffffff0b; }
    .profile-avatar { width:2.1rem; height:2.1rem; flex:0 0 2.1rem; display:grid; place-items:center; border:2px solid #ffffff48; border-radius:50%; background:linear-gradient(140deg,#6b7ce7,#a86ff0); color:#fff; font-size:0.77rem; font-weight:850; }
    .profile-copy { min-width:0; flex:1; display:grid; gap:.13rem; }
    .profile-copy strong { overflow:hidden; color:#fff; text-overflow:ellipsis; white-space:nowrap; font-size:0.82rem; }
    .profile-copy small { color:#aabbd8; font-size:0.66rem; }
    .sidebar-profile>.bi { color:#9aafd0; font-size:0.86rem; }
    .nav-caption { margin:0 .6rem .55rem; color:#7894bd; font-size:0.69rem; font-weight:850; letter-spacing:.16em; }
    .platform-sidebar nav { display:grid; gap:.28rem; }
    .platform-sidebar .nav-link { min-height:2.45rem; position:relative; display:flex; align-items:center; gap:.65rem; padding:0 .65rem; border:1px solid transparent; border-radius:.62rem; color:#c5d3e9; text-decoration:none; font-size:0.87rem; font-weight:600; transition:background .16s,color .16s,transform .16s; }
    .platform-sidebar .nav-link:hover { background:#ffffff12; color:#fff; transform:translateX(2px); }
    .platform-sidebar .nav-link.active { border-color:#ffffff1a; background:linear-gradient(105deg,#1674ed,#2d8bff); color:#fff; box-shadow:0 8px 18px #1471ed39; }
    .nav-icon { width:1.15rem; height:1.15rem; flex:0 0 1.15rem; display:grid; place-items:center; color:#abc2e5; }
    .nav-icon .bi { font-size:.95rem; line-height:1; }
    .nav-link.active .nav-icon { color:#fff; }
    .nav-label { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .nav-count { min-width:1.25rem; margin-left:auto; padding:.12rem .28rem; border-radius:.38rem; background:#ffffff17; color:#dce8fb; font-size:0.71rem; text-align:center; }
    .sidebar-bottom { display:grid; gap:.5rem; margin-top:auto; }
    .sidebar-footnote { min-height:2.15rem; display:flex; align-items:center; gap:.5rem; padding:0 .55rem; border:1px solid #ffffff13; border-radius:.58rem; color:#a9bfde; font-size:0.69rem; }
    .footnote-mark { width:.85rem; flex:0 0 .85rem; color:#9fceff; font-size:.75rem; text-align:center; }
    .sidebar-signout { min-height:2.25rem; display:flex; align-items:center; gap:.65rem; padding:0 .65rem; border:1px solid #ffffff14; border-radius:.6rem; background:#ffffff08; color:#d4e0f1; text-align:left; font:inherit; font-size:0.86rem; cursor:pointer; }
    .sidebar-signout:hover { border-color:#fc718144; background:#fc718318; color:#ffd5d5; }
    .sidebar-collapsed .sidebar-top { padding-bottom:1rem; }
    .sidebar-collapsed .platform-brand { justify-content:center; }
    .sidebar-collapsed .brand-copy,.sidebar-collapsed .sidebar-profile,.sidebar-collapsed .nav-caption,.sidebar-collapsed .nav-label,.sidebar-collapsed .nav-count,.sidebar-collapsed .sidebar-footnote { display:none; }
    .sidebar-collapsed .platform-sidebar nav { gap:.45rem; }
    .sidebar-collapsed .platform-sidebar .nav-link,.sidebar-collapsed .sidebar-signout { justify-content:center; padding:0; }
    .sidebar-collapsed .nav-icon { width:1.25rem; height:1.25rem; flex-basis:1.25rem; }
    .sidebar-collapsed .sidebar-signout { border-color:transparent; background:transparent; }
    .platform-main { min-width:0; flex:1 1 0; }
    .topbar { min-height:4.15rem; display:flex; align-items:center; justify-content:space-between; gap:1rem; padding:.55rem clamp(1rem,2vw,1.7rem); border-bottom:1px solid #e4eaf4; background:#fff; box-shadow:0 3px 14px #152d5307; }
    .topbar-start,.topbar-end { min-width:0; display:flex; align-items:center; gap:.75rem; }
    .sidebar-toggle { width:2.15rem; height:2.15rem; flex:0 0 2.15rem; display:grid; place-items:center; border:1px solid #e4eaf4; border-radius:.62rem; background:#fff; color:#31527f; cursor:pointer; transition:background .15s,border-color .15s,color .15s; }
    .sidebar-toggle:hover { border-color:#b9d1f3; background:#f2f7ff; color:#166bd2; }
    .sidebar-toggle .bi { font-size:1.15rem; }
    .global-search { width:min(31vw,23rem); min-width:13rem; min-height:2.35rem; display:flex; align-items:center; gap:.55rem; padding:0 .7rem; border:1px solid #e0e8f3; border-radius:.66rem; background:#fafcff; color:#6780a5; }
    .global-search>.bi { font-size:.78rem; }
    .global-search input { width:100%; min-width:0; border:0; outline:0; background:transparent; color:#243b61; font:inherit; font-size:0.82rem; }
    .global-search input::placeholder { color:#94a3b8; }
    .global-search kbd { flex:0 0 auto; padding:.13rem .28rem; border:1px solid #e4eaf2; border-radius:.3rem; background:#fff; color:#99a5b7; font-size:0.65rem; }
    .topbar-end { gap:.7rem; }
    .notification-button { width:2.2rem; height:2.2rem; position:relative; display:grid; place-items:center; border:1px solid #e5ebf4; border-radius:50%; background:#fff; color:#35527b; text-decoration:none; cursor:pointer; }
    .notification-button>.bi { font-size:.95rem; }
    .notification-indicator { position:absolute; top:.38rem; right:.4rem; width:.42rem; height:.42rem; border:2px solid #fff; border-radius:50%; background:#f04e59; }
    .topbar-separator { height:1.7rem; border-left:1px solid #e6ebf3; }
    .period-chip { display:inline-flex; align-items:center; gap:.42rem; padding:.48rem .62rem; border:1px solid #e1e8f2; border-radius:.58rem; background:#fff; color:#435a7d; font-size:0.74rem; white-space:nowrap; }
    .period-chip>.bi { color:#6685b2; }
    .topbar-user { display:flex; align-items:center; gap:.45rem; padding:.2rem .1rem .2rem .35rem; color:#344766; }
    .user-avatar { width:2rem; height:2rem; display:grid; place-items:center; border:2px solid #e1e7ff; border-radius:50%; background:linear-gradient(135deg,#6868de,#9275f4); color:#fff; font-size:0.77rem; font-weight:800; }
    .topbar-user>span:nth-child(2) { display:grid; gap:.08rem; }
    .topbar-user strong { font-size:0.78rem; }
    .topbar-user small { color:#8996aa; font-size:0.65rem; }
    .user-menu-mark { color:#8391a8; font-size:.7rem; }
    .page-content { width:min(100%,1680px); margin:0 auto; padding:1.05rem clamp(1rem,2vw,1.65rem) 1.5rem; }
    .welcome-row { display:flex; align-items:flex-end; justify-content:space-between; gap:1rem; margin:0 0 .95rem; }
    .eyebrow { margin:0 0 .22rem; color:#3976c6; font-size:0.69rem; font-weight:850; letter-spacing:.14em; }
    .welcome-row h2 { margin:0; color:#17294c; font-size:1.28rem; font-weight:800; letter-spacing:-.04em; }
    .welcome-row p:last-child { margin:.22rem 0 0; color:#7d8ba4; font-size:0.84rem; }
    .primary-action,.submit-button { min-height:2.35rem; display:inline-flex; align-items:center; justify-content:center; gap:.42rem; padding:0 .85rem; border:0; border-radius:.62rem; background:linear-gradient(105deg,#176bd0,#308af2); color:#fff; text-decoration:none; font:inherit; font-size:0.82rem; font-weight:750; box-shadow:0 6px 15px #2678e12c; cursor:pointer; transition:transform .16s,box-shadow .16s; }
    .primary-action:hover,.submit-button:hover:not(:disabled) { transform:translateY(-1px); box-shadow:0 9px 18px #2678e13b; color:#fff; }
    .stats-grid,.dashboard-grid,.insights-grid { margin-bottom:.75rem; }
    .stat-card { min-width:0; height:100%; min-height:5.15rem; position:relative; display:flex; align-items:center; gap:.68rem; overflow:hidden; padding:.72rem; border:1px solid #e2eaf5; border-radius:.76rem; background:#fff; box-shadow:0 4px 16px #1a386509; transition:transform .16s,box-shadow .16s; }
    .stat-card:hover { transform:translateY(-2px); box-shadow:0 9px 22px #1a386515; }
    .stat-icon { width:2.75rem; height:2.75rem; flex:0 0 2.75rem; display:grid; place-items:center; border-radius:.75rem; background:linear-gradient(145deg,#3293ff,#1165dc); color:#fff; box-shadow:0 5px 13px #1769d528; }
    .stat-icon .bi { font-size:1.18rem; line-height:1; }
    .active-stat .stat-icon { background:linear-gradient(145deg,#23c883,#079b61); box-shadow:0 5px 13px #07875b26; }
    .provisioning-stat .stat-icon { background:linear-gradient(145deg,#a06bff,#7440dc); box-shadow:0 5px 13px #7040d526; }
    .issue-stat .stat-icon { background:linear-gradient(145deg,#ffbd43,#ef8f12); box-shadow:0 5px 13px #e68a1726; }
    .stat-card>div { min-width:0; display:grid; gap:.08rem; }
    .stat-card small { color:#64748b; font-size:0.77rem; }
    .stat-card strong { color:#162951; font-size:1.18rem; font-weight:850; letter-spacing:-.035em; line-height:1.1; }
    .stat-caption { overflow:hidden; color:#98a4b6; text-overflow:ellipsis; white-space:nowrap; font-size:0.65rem; }
    .surface { min-width:0; border:1px solid #e2eaf5; border-radius:.8rem; background:#fff; box-shadow:0 5px 18px #1a386509; }
    .growth-panel,.recent-panel,.health-panel,.subscription-panel,.quick-actions-panel,.schools-panel,.registration-panel { padding:.85rem; }
    .panel-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:.65rem; }
    .panel-heading h3,.registration-heading h3 { margin:0; color:#1d3155; font-size:.76rem; font-weight:800; letter-spacing:-.02em; }
    .panel-heading .eyebrow { margin-bottom:.18rem; }
    .period-chip { padding:.32rem .42rem; border-radius:.45rem; font-size:0.65rem; }
    .chart-summary { display:flex; align-items:baseline; gap:.4rem; margin:.6rem 0 .35rem; }
    .chart-summary strong { color:#1b3767; font-size:1.3rem; font-weight:850; letter-spacing:-.04em; }
    .chart-summary span { color:#8a97ac; font-size:0.66rem; }
    .bar-chart { height:7rem; display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:.42rem; padding:.45rem .18rem .2rem; border-bottom:1px solid #e9eef6; background:repeating-linear-gradient(to bottom,transparent 0,transparent 1.7rem,#edf1f7 1.73rem,#edf1f7 1.77rem); }
    .chart-column { min-width:0; display:grid; grid-template-rows:.72rem 1fr .8rem; justify-items:center; align-items:end; gap:.15rem; }
    .bar-value { color:#8a98ae; font-size:0.65rem; }
    .bar-track { width:min(1.6rem,72%); height:100%; display:flex; align-items:flex-end; overflow:hidden; border-radius:.3rem .3rem 0 0; background:#edf3ff; }
    .bar-fill { width:100%; min-height:.16rem; border-radius:.3rem .3rem 0 0; background:linear-gradient(180deg,#56a3ff,#2776e4); box-shadow:0 4px 12px #2678e12b; transition:height .35s ease; }
    .chart-column small { color:#78869d; font-size:0.65rem; }
    .chart-footnote { display:flex; align-items:center; gap:.32rem; margin:.5rem 0 0; color:#72819a; font-size:0.65rem; }
    .chart-legend-dot { width:.38rem; height:.38rem; border-radius:50%; background:#3389f4; }
    .chart-footnote-note { margin-left:auto; color:#a0aabc; font-size:0.65rem; }
    .recent-panel { display:flex; flex-direction:column; }
    .text-link { color:#2376da; text-decoration:none; font-size:0.69rem; font-weight:700; white-space:nowrap; }
    .recent-list { display:grid; gap:.1rem; margin-top:.4rem; }
    .recent-school { min-width:0; min-height:2.45rem; display:flex; align-items:center; gap:.4rem; border-bottom:1px solid #edf1f7; }
    .recent-school:last-child { border-bottom:0; }
    .school-avatar,.directory-avatar { width:1.55rem; height:1.55rem; flex:0 0 1.55rem; display:grid; place-items:center; border-radius:.48rem; background:#e8f1ff; color:#3f77c8; font-size:0.77rem; font-weight:800; }
    .recent-school-info { min-width:0; flex:1; display:grid; gap:.08rem; }
    .recent-school-info strong { overflow:hidden; color:#263a5d; text-overflow:ellipsis; white-space:nowrap; font-size:0.7rem; }
    .recent-school-info small { overflow:hidden; color:#98a3b5; text-overflow:ellipsis; white-space:nowrap; font-size:0.65rem; }
    .status-chip { max-width:5.5rem; overflow:hidden; padding:.2rem .32rem; border-radius:999px; background:#f1f3f7; color:#647188; font-size:0.65rem; font-weight:800; text-overflow:ellipsis; white-space:nowrap; }
    .status-chip.active { background:#e8f7ef; color:#178151; }
    .empty-recent { min-height:7rem; display:grid; align-content:center; justify-items:center; gap:.25rem; color:#98a5b7; text-align:center; }
    .empty-recent>.bi { color:#6f9bd4; font-size:1.25rem; }
    .empty-recent strong { color:#526580; font-size:0.82rem; }
    .empty-recent small { font-size:0.65rem; }
    .network-card { min-height:100%; position:relative; overflow:hidden; padding:.9rem; border:1px solid #1f4b8a; border-radius:.8rem; background:linear-gradient(145deg,#10499c 0%,#087ee0 63%,#43b4fb 100%); box-shadow:0 8px 22px #1268cb24; }
    .network-card::after { position:absolute; z-index:0; inset:38% 0 0; background:linear-gradient(180deg,#12489100,#09326bd9); content:''; pointer-events:none; }
    .network-kicker,.network-card h3,.network-card>p:not(.network-kicker),.network-action { position:relative; z-index:1; }
    .network-kicker { margin:.1rem 0 .35rem; color:#c9e4ff; font-size:0.65rem; font-weight:850; letter-spacing:.11em; }
    .network-card h3 { margin:0; color:#fff; font-size:1rem; font-weight:850; line-height:1.12; letter-spacing:-.035em; }
    .network-card>p:not(.network-kicker) { max-width:10rem; margin:.3rem 0 .5rem; color:#e2f1ff; font-size:0.65rem; line-height:1.4; }
    .network-action { display:inline-flex; align-items:center; gap:.35rem; min-height:1.55rem; padding:0 .5rem; border:1px solid #ffffff60; border-radius:.42rem; background:#fff; color:#1765be; text-decoration:none; font-size:0.65rem; font-weight:800; }
    .campus-art { position:absolute; right:-1.5rem; bottom:0; z-index:0; width:115%; height:58%; object-fit:cover; object-position:76% 55%; opacity:.96; }
    .insights-grid { margin-bottom:.75rem; }
    .health-list { display:grid; gap:.55rem; margin-top:.6rem; }
    .health-row>div:first-child { display:flex; align-items:center; justify-content:space-between; margin-bottom:.22rem; color:#687993; font-size:0.66rem; }
    .health-row strong { color:#21395f; font-size:0.71rem; }
    .health-track { height:.36rem; overflow:hidden; border-radius:999px; background:#edf2f8; }
    .health-track>span { height:100%; display:block; min-width:2px; border-radius:inherit; transition:width .25s ease; }
    .health-active { background:linear-gradient(90deg,#37c98b,#0b9f67); }
    .health-pending { background:linear-gradient(90deg,#77b5ff,#397de0); }
    .health-issues { background:linear-gradient(90deg,#ffc65a,#ed941f); }
    .subscription-content { min-height:6.1rem; display:flex; align-items:center; justify-content:center; gap:1rem; }
    .subscription-donut { width:5.1rem; height:5.1rem; flex:0 0 5.1rem; display:grid; align-content:center; justify-items:center; border-radius:50%; position:relative; color:#172b51; }
    .subscription-donut::before { position:absolute; inset:.75rem; border-radius:50%; background:#fff; content:''; }
    .subscription-donut span,.subscription-donut small { position:relative; z-index:1; }
    .subscription-donut span { font-size:.9rem; font-weight:850; }
    .subscription-donut small { color:#8391a8; font-size:0.65rem; }
    .subscription-legend { min-width:7rem; display:grid; gap:.38rem; margin:0; padding:0; list-style:none; }
    .subscription-legend li { display:grid; grid-template-columns:.45rem 1fr auto; align-items:center; gap:.35rem; color:#60718e; font-size:0.65rem; }
    .subscription-legend li>i { width:.42rem; height:.42rem; border-radius:50%; }
    .subscription-legend strong { color:#172b51; font-size:0.73rem; }
    .legend-active { background:#10b981; }
    .legend-pending { background:#f4ae2c; }
    .legend-other { background:#dce4ef; }
    .quick-actions { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:.38rem; margin-top:.65rem; }
    .quick-action { min-width:0; min-height:4.3rem; display:grid; align-content:center; justify-items:center; gap:.35rem; padding:.38rem .15rem; border:1px solid transparent; border-radius:.62rem; background:#edf4ff; color:#216bd1; text-decoration:none; font:inherit; font-size:0.65rem; font-weight:700; cursor:pointer; transition:transform .15s,box-shadow .15s; }
    .quick-action:hover:not(:disabled) { transform:translateY(-2px); box-shadow:0 7px 14px #184b901b; color:#155cb5; }
    .quick-action>.bi { font-size:1.05rem; }
    .directory-action { background:#f0edff; color:#7751d5; }
    .billing-action { background:#e8f8f0; color:#059967; }
    .refresh-action { background:#edf4ff; color:#216bd1; }
    .management-grid { align-items:stretch; }
    .quick-action:disabled { opacity:.6; cursor:wait; }
    .directory-row { min-width:0; min-height:2.55rem; border-color:#edf1f7!important; }
    .directory-avatar { background:#f0edff; color:#7656ca; }
    .directory-school { min-width:0; display:grid; }
    .directory-school strong,.directory-school small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .directory-school strong { color:#2c3f61; font-size:0.69rem; }
    .directory-school small { color:#8d9ab0; font-size:0.65rem; }
    .registration-heading { display:flex; align-items:center; gap:.5rem; }
    .registration-icon { width:1.9rem; height:1.9rem; display:grid; place-items:center; border-radius:.55rem; background:#eaf2ff; color:#307ce0; }
    .registration-intro { margin:.35rem 0 .5rem; color:#8794a9; font-size:0.66rem; }
    .registration-panel label { color:#63738d; }
    .registration-panel .form-control { min-height:1.9rem; padding:.3rem .45rem; border-radius:.42rem; font-size:0.67rem; }
    .submit-button { width:100%; min-height:2rem; font-size:0.69rem; }
    .result-card { display:grid; gap:.3rem; margin-top:.5rem; }
    .error-banner { display:flex; align-items:center; gap:.55rem; margin:0 0 .65rem; padding:.55rem .65rem; border:1px solid #f2d0cc; border-radius:.55rem; background:#fff5f3; color:#a8463d; font-size:0.74rem; }
    .error-banner>span { flex:1; }
    .error-banner button { width:1.35rem; height:1.35rem; display:grid; place-items:center; border:0; background:transparent; color:inherit; cursor:pointer; }
    @media(max-width:1199px) { .network-card { min-height:12rem; } .campus-art { width:75%; height:100%; right:0; object-position:right center; } }
    @media(max-width:900px) { .platform-layout,.platform-layout.sidebar-collapsed { display:block!important; } .platform-sidebar { position:relative; width:100%; height:auto; overflow:visible; padding:.65rem .8rem; } .sidebar-top { justify-content:flex-start; padding:0 0 .55rem; } .sidebar-profile { display:none; } .sidebar-bottom { position:absolute; top:.62rem; right:.8rem; margin:0; } .sidebar-footnote { display:none; } .platform-sidebar nav { display:flex; gap:.25rem; overflow-x:auto; padding:.1rem 0; } .nav-caption { display:none; } .platform-sidebar .nav-link { min-height:2.15rem; flex:0 0 auto; padding:0 .55rem; font-size:0.78rem; } .nav-count { display:none; } .sidebar-collapsed .brand-copy,.sidebar-collapsed .nav-label { display:initial; } .sidebar-collapsed .platform-sidebar .nav-link { justify-content:flex-start; padding:0 .55rem; } .sidebar-signout { min-height:1.85rem; padding:0 .5rem; border:1px solid #ffffff25; border-radius:.45rem; font-size:0.73rem; } .sidebar-toggle { width:1.95rem; height:1.95rem; } }
    @media(max-width:650px) { .topbar { min-height:3.7rem; padding:.45rem .65rem; } .topbar-start,.topbar-end { gap:.4rem; } .topbar-user>span:nth-child(2),.user-menu-mark,.topbar-separator { display:none; } .user-avatar { width:1.8rem; height:1.8rem; } .global-search { width:auto; min-width:0; flex:1; min-height:2.1rem; } .period-chip { padding:.4rem; font-size:0.65rem; } .page-content { padding:.8rem .65rem 1.2rem; } .welcome-row { align-items:flex-start; flex-direction:column; gap:.6rem; } .welcome-row h2 { font-size:1.12rem; } .welcome-row p:last-child { font-size:0.77rem; } .stat-card { min-height:4.6rem; gap:.55rem; padding:.58rem; } .stat-icon { width:2.3rem; height:2.3rem; flex-basis:2.3rem; } .stat-card small { font-size:0.71rem; } .stat-card strong { font-size:1.05rem; } .stat-caption { font-size:0.65rem; } .network-card { min-height:11rem; } .campus-art { width:78%; height:100%; } .directory-row { grid-template-columns:auto minmax(0,1fr) auto; gap:.4rem; padding:.3rem 0; } .directory-plan,.directory-row time { display:none; } }
    @media(max-width:380px) { .topbar-end { gap:.25rem; } .period-chip { max-width:2rem; overflow:hidden; white-space:nowrap; } .topbar-start { flex:1; } .global-search { min-width:0; } .quick-actions { gap:.22rem; } .quick-action { font-size:0.65rem; } }
  `],
})
export class PlatformDashboardPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  private readonly document = inject(DOCUMENT);
  stats: PlatformStats | null = null;
  schools: SchoolSummary[] = [];
  recentSchools: SchoolSummary[] = [];
  schoolGrowth: SchoolGrowthBar[] = [];
  registration: RegistrationResult | null = null;
  sidebarCollapsed = false;
  loading = false;
  saving = false;
  error = '';
  schoolSearch = '';
  form = {
    name: '',
    slug: '',
    hostname: '',
    adminFirstName: '',
    adminLastName: '',
    adminEmail: '',
    adminInitialPassword: '',
  };

  get newSchoolsInPeriod(): number {
    return this.schoolGrowth.reduce((total, month) => total + month.value, 0);
  }

  get visibleSchools(): SchoolSummary[] {
    const query = this.schoolSearch.trim().toLocaleLowerCase();
    if (!query) return this.schools;
    return this.schools.filter((school) =>
      [school.name, school.slug, ...school.domains.map((domain) => domain.hostname)]
        .some((value) => value.toLocaleLowerCase().includes(query)),
    );
  }

  get activeSchoolPercent(): number {
    const total = Math.max(1, this.stats?.totalSchools ?? this.schools.length);
    return Math.min(100, ((this.stats?.activeSchools ?? 0) / total) * 100);
  }

  get provisioningPercent(): number {
    const total = Math.max(1, this.stats?.totalSchools ?? this.schools.length);
    return Math.min(100, ((this.stats?.provisioning ?? 0) / total) * 100);
  }

  get issuePercent(): number {
    const total = Math.max(1, this.stats?.totalSchools ?? this.schools.length);
    return Math.min(100, ((this.stats?.failedProvisioning ?? 0) / total) * 100);
  }

  get subscriptionCounts(): { active: number; pending: number; other: number } {
    const active = this.schools.filter((school) => school.subscription?.status.toUpperCase() === 'ACTIVE').length;
    const pending = this.schools.filter((school) => school.subscription?.status.toUpperCase() === 'PENDING').length;
    return { active, pending, other: this.schools.length - active - pending };
  }

  get subscriptionDonut(): string {
    const { active, pending } = this.subscriptionCounts;
    const total = this.schools.length;
    if (!total) return 'conic-gradient(#e3eaf3 0 100%)';
    const activeEnd = (active / total) * 100;
    const pendingEnd = activeEnd + (pending / total) * 100;
    return `conic-gradient(#10b981 0 ${activeEnd}%, #f4ae2c ${activeEnd}% ${pendingEnd}%, #dce4ef ${pendingEnd}% 100%)`;
  }

  ngOnInit(): void {
    try {
      this.sidebarCollapsed = this.document.defaultView?.localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      this.sidebarCollapsed = false;
    }
    void this.load();
  }

  toggleSidebar(): void {
    this.sidebarCollapsed = !this.sidebarCollapsed;
    try {
      this.document.defaultView?.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(this.sidebarCollapsed));
    } catch {
      // The sidebar remains usable when browser storage is unavailable.
    }
  }

  async load(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [stats, schoolList] = await Promise.all([
        firstValueFrom(this.http.get<PlatformStats>('/api/v1/platform/dashboard')),
        firstValueFrom(this.http.get<{ items: SchoolSummary[] }>('/api/v1/platform/schools')),
      ]);
      this.stats = stats;
      this.schools = schoolList.items;
      this.recentSchools = [...schoolList.items]
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        .slice(0, 4);
      this.schoolGrowth = this.buildSchoolGrowth(schoolList.items);
    } catch (error: unknown) {
      if (error instanceof HttpErrorResponse && error.status === 401) {
        this.sessions.clear();
        await this.router.navigateByUrl('/platform/login');
        return;
      }
      this.error = error instanceof TimeoutError
        ? 'The platform API did not respond within 15 seconds. Check that it is running, then retry.'
        : error instanceof HttpErrorResponse && error.status === 0
          ? 'Could not reach the platform API. Check that the API server is running, then retry.'
          : 'Platform information could not be loaded. Retry in a moment.';
    } finally {
      this.loading = false;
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

  private buildSchoolGrowth(schools: SchoolSummary[]): SchoolGrowthBar[] {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      return {
        key: `${year}-${month}`,
        label: new Intl.DateTimeFormat('en', { month: 'short' }).format(date),
        value: schools.filter((school) => school.createdAt.slice(0, 7) === `${year}-${month}`).length,
      };
    });
    const maximum = Math.max(1, ...months.map((month) => month.value));
    return months.map((month) => ({
      ...month,
      height: month.value ? Math.max(12, (month.value / maximum) * 100) : 3,
    }));
  }
}

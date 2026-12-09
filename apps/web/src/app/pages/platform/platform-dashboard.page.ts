import { DatePipe, DOCUMENT } from '@angular/common';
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
    <main class="platform-layout" [class.sidebar-collapsed]="sidebarCollapsed">
      <aside class="platform-sidebar" aria-label="Platform navigation">
        <div class="sidebar-top">
          <a class="platform-brand" routerLink="/platform/dashboard" aria-label="Smart School platform dashboard">
            <span class="platform-mark" aria-hidden="true">
              <svg viewBox="0 0 48 48" fill="none"><path d="M24 7 3.5 17.5 24 28l20.5-10.5L24 7Z" fill="currentColor"/><path d="M10 23v10.5c8.2 7.1 19.8 7.1 28 0V23L24 32l-14-9Z" fill="currentColor"/><path d="M43 19v12" stroke="#ffb342" stroke-width="3" stroke-linecap="round"/><path d="m24 3 2.1 3.8 4.2.6-3 2.9.7 4.1-4-2-3.8 2 .7-4.1-3-2.9 4.1-.6L24 3Z" fill="#ffb342"/></svg>
            </span>
            <span class="brand-copy"><strong>Smart <em>School</em></strong><small>PLATFORM CONSOLE</small></span>
          </a>
          <button class="sidebar-toggle" type="button" (click)="toggleSidebar()" [attr.aria-expanded]="!sidebarCollapsed" aria-controls="platform-nav" [attr.aria-label]="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'" [title]="sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5-7 7 7 7" /></svg>
          </button>
        </div>

        <div class="sidebar-group">
          <p class="nav-caption">WORKSPACE</p>
          <nav id="platform-nav">
            <a class="nav-link active" href="#platform-dashboard" title="Dashboard"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1V10Z" /></svg></span><span class="nav-label">Dashboard</span></a>
            <a class="nav-link" href="#platform-schools" title="Schools"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-5h6v5M8 10h.01M12 10h.01M16 10h.01" /></svg></span><span class="nav-label">Schools</span><span class="nav-count">{{ stats?.totalSchools ?? schools.length }}</span></a>
            <a class="nav-link" routerLink="/platform/billing" title="Plans and revenue"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 6h16v12H4zM4 10h16M8 15h3" /></svg></span><span class="nav-label">Plans &amp; revenue</span><span class="nav-chevron">↗</span></a>
          </nav>
        </div>

        <div class="sidebar-bottom">
          <div class="sidebar-footnote"><span class="footnote-mark">◈</span><span class="nav-label">Platform control center</span></div>
          <button class="sidebar-signout" type="button" (click)="logout()" title="Sign out"><span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M10 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h5M16 16l5-4-5-4M21 12H9" /></svg></span><span class="nav-label">Sign out</span></button>
        </div>
      </aside>

      <section class="platform-main">
        <header class="topbar" id="platform-dashboard">
          <div class="topbar-title"><span class="topbar-kicker">SMART SCHOOL / PLATFORM</span><h1>Super Admin Dashboard</h1></div>
          <div class="topbar-user"><span class="user-avatar">SA</span><span><strong>Super Admin</strong><small>Platform owner</small></span><span class="user-menu-mark" aria-hidden="true">⌄</span></div>
        </header>

        <div class="page-content">
          @if (error) { <p class="error-banner" role="alert"><span>{{ error }}</span><button type="button" aria-label="Dismiss error" (click)="error = ''">×</button></p> }

          <section class="welcome-row">
            <div><p class="eyebrow">PLATFORM AT A GLANCE</p><h2>Welcome back, Admin</h2><p>Here’s what’s happening across your school network.</p></div>
            <a class="primary-action" href="#platform-registration"><span aria-hidden="true">＋</span> Register a school</a>
          </section>

          @if (stats; as overview) {
            <section class="stats-grid" aria-label="Platform overview">
              <article class="stat-card schools-stat"><span class="stat-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 20h18M5 20V9l7-5 7 5v11M9 20v-5h6v5M8 10h.01M12 10h.01M16 10h.01" /></svg></span><div><small>Registered schools</small><strong>{{ overview.totalSchools }}</strong><span class="stat-caption">Across the Smart School network</span></div></article>
              <article class="stat-card active-stat"><span class="stat-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4L19 6" /><circle cx="12" cy="12" r="9" /></svg></span><div><small>Active schools</small><strong>{{ overview.activeSchools }}</strong><span class="stat-caption">Ready for school operations</span></div></article>
              <article class="stat-card provisioning-stat"><span class="stat-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v4m0 10v4M3 12h4m10 0h4M5.6 5.6l2.8 2.8m7.2 7.2 2.8 2.8m0-12.8-2.8 2.8m-7.2 7.2-2.8 2.8" /><circle cx="12" cy="12" r="4" /></svg></span><div><small>Provisioning</small><strong>{{ overview.provisioning }}</strong><span class="stat-caption">School setup in progress</span></div></article>
              <article class="stat-card issue-stat"><span class="stat-icon"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 8v5m0 3h.01" /><path d="m10.3 3.8-8 14A2 2 0 0 0 4 20.7h16a2 2 0 0 0 1.7-2.9l-8-14a2 2 0 0 0-3.4 0Z" /></svg></span><div><small>Needs attention</small><strong>{{ overview.failedProvisioning }}</strong><span class="stat-caption">Provisioning issues to review</span></div></article>
            </section>
          } @else {
            <section class="loading-card" role="status">Loading platform overview…</section>
          }

          <section class="dashboard-grid" aria-label="School network overview">
            <article class="surface growth-panel">
              <header class="panel-heading"><div><p class="eyebrow">SCHOOL GROWTH</p><h3>New school registrations</h3></div><span class="period-chip">Last 6 months <b>⌄</b></span></header>
              <div class="chart-summary"><strong>{{ newSchoolsInPeriod }}</strong><span>schools registered in this period</span></div>
              <div class="bar-chart" role="img" aria-label="School registrations by month for the last six months">
                @for (bar of schoolGrowth; track bar.key) {
                  <div class="chart-column"><span class="bar-value">{{ bar.value }}</span><div class="bar-track"><span class="bar-fill" [style.height.%]="bar.height"></span></div><small>{{ bar.label }}</small></div>
                }
              </div>
              <div class="chart-footnote"><span class="chart-legend-dot"></span>Schools created by month <span class="chart-footnote-note">Based on platform registration dates</span></div>
            </article>

            <article class="surface recent-panel">
              <header class="panel-heading"><div><p class="eyebrow">LATEST ONBOARDING</p><h3>Recent schools</h3></div><a href="#platform-schools" class="text-link">View all <span aria-hidden="true">→</span></a></header>
              @if (recentSchools.length) {
                <div class="recent-list">
                  @for (school of recentSchools; track school.id) {
                    <article class="recent-school"><span class="school-avatar">{{ school.name.slice(0, 1).toUpperCase() }}</span><span class="recent-school-info"><strong>{{ school.name }}</strong><small>{{ school.domains[0]?.hostname ?? school.slug }}</small></span><span class="status-chip" [class.active]="school.status === 'ACTIVE'">{{ school.status }}</span></article>
                  }
                </div>
              } @else { <div class="empty-recent"><span aria-hidden="true">▦</span><strong>No schools yet</strong><small>Registered schools will appear here.</small></div> }
            </article>

            <aside class="network-card">
              <div class="network-glow"></div><p class="network-kicker">BUILT FOR BETTER LEARNING</p><h3>One platform.<br />Every school.</h3><p>Bring a new school into your connected network.</p>
              <a href="#platform-registration" class="network-action">Start onboarding <span aria-hidden="true">→</span></a>
              <svg class="campus-art" viewBox="0 0 250 145" fill="none" aria-hidden="true"><path d="M10 136h230" stroke="#C8D8FB" stroke-width="3" stroke-linecap="round"/><path d="M61 130V71h128v59H61Z" fill="#F8FBFF"/><path d="m49 73 76-43 76 43H49Z" fill="#8BB8F7"/><path d="M112 49h26v21h-26z" fill="#F4AA47"/><path d="M71 83h24v21H71zm40 0h28v21h-28zm44 0h22v21h-22zm-84 31h24v16H71zm40 0h28v16h-28zm44 0h22v16h-22z" fill="#C4D9FC"/><path d="M116 105h19v25h-19z" fill="#527FC6"/><path d="M125 20v-9m-8 11 8-7 8 7" stroke="#F4AA47" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/><path d="M31 129c-1-16 5-27 14-27s15 11 14 27M205 129c-1-16 5-27 14-27s15 11 14 27" stroke="#56A676" stroke-width="4" stroke-linecap="round"/><circle cx="44" cy="98" r="13" fill="#6BC18A"/><circle cx="218" cy="98" r="13" fill="#6BC18A"/><path d="M18 123c-8-2-11-7-9-13 7 0 11 4 9 13Zm223 0c8-2 11-7 9-13-7 0-11 4-9 13Z" fill="#87CE9E"/></svg>
            </aside>
          </section>

          <section class="management-grid" id="platform-schools">
            <article class="surface schools-panel">
              <header class="panel-heading"><div><p class="eyebrow">NETWORK DIRECTORY</p><h3>All schools</h3><small class="panel-subtitle">School accounts registered on the platform</small></div><button class="quiet-button" type="button" (click)="load()" [disabled]="loading">{{ loading ? 'Refreshing…' : 'Refresh' }} <span aria-hidden="true">↻</span></button></header>
              @if (!schools.length) { <div class="empty-directory"><span aria-hidden="true">▦</span><strong>No schools registered yet</strong><small>Register a school to start provisioning its workspace.</small></div> }
              @else {
                <div class="school-directory">
                  @for (school of schools; track school.id) {
                    <article class="directory-row"><span class="directory-avatar">{{ school.name.slice(0, 1).toUpperCase() }}</span><span class="directory-school"><strong>{{ school.name }}</strong><small>{{ school.domains[0]?.hostname ?? school.slug }}</small></span><span class="directory-plan">{{ school.subscription?.plan?.name ?? 'No plan' }}</span><span class="status-chip" [class.active]="school.status === 'ACTIVE'">{{ school.status }}</span><time>{{ school.createdAt | date:'d MMM y':'UTC' }}</time></article>
                  }
                </div>
              }
            </article>

            <article class="surface registration-panel" id="platform-registration">
              <div class="registration-heading"><span class="registration-icon" aria-hidden="true">＋</span><div><p class="eyebrow">SCHOOL ONBOARDING</p><h3>Register a school</h3></div></div>
              <p class="registration-intro">Create a school workspace and provision its isolated database.</p>
              <form (ngSubmit)="registerSchool()">
                <label>School name<input class="form-control" name="name" required maxlength="160" [(ngModel)]="form.name" placeholder="e.g. Green Valley School" /></label>
                <div class="form-row"><label>Subdomain<input class="form-control" name="slug" required pattern="[a-z0-9-]+" [(ngModel)]="form.slug" placeholder="green-valley" /></label><label>School hostname<input class="form-control" name="hostname" required [(ngModel)]="form.hostname" placeholder="school.example.in" /></label></div>
                <div class="form-row"><label>Admin first name<input class="form-control" name="adminFirstName" required [(ngModel)]="form.adminFirstName" /></label><label>Admin last name<input class="form-control" name="adminLastName" required [(ngModel)]="form.adminLastName" /></label></div>
                <label>School admin email<input class="form-control" name="adminEmail" type="email" required [(ngModel)]="form.adminEmail" /></label>
                <label>Initial password <small>(16 characters minimum)</small><input class="form-control" name="adminInitialPassword" type="password" minlength="16" required [(ngModel)]="form.adminInitialPassword" autocomplete="new-password" /></label>
                <button class="submit-button" type="submit" [disabled]="saving">{{ saving ? 'Registering…' : 'Register and provision' }} <span aria-hidden="true">→</span></button>
              </form>
              @if (registration) { <div class="result-card" role="status"><strong>School registration {{ registration.status.toLowerCase() }}</strong><span>Provisioning job: {{ registration.provisioningJobId }}</span>@if (registration.domainVerification) { <small>Add the DNS TXT record to verify the school domain.</small><code>{{ registration.domainVerification.recordName }} TXT {{ registration.domainVerification.recordValue }}</code> }</div> }
            </article>
          </section>
        </div>
      </section>
    </main>
  `,
  styles: [`
    :host { display:block; min-height:100vh; }
    .platform-layout { --rail-width:264px; min-height:100vh; display:grid; grid-template-columns:var(--rail-width) minmax(0,1fr); background:#f1f5fc; color:#142445; transition:grid-template-columns .22s ease; }
    .platform-layout.sidebar-collapsed { --rail-width:82px; }
    .platform-sidebar { position:sticky; top:0; z-index:3; height:100vh; display:flex; flex-direction:column; overflow:hidden; padding:1rem .85rem .8rem; background:linear-gradient(165deg,#162444 0%,#1d3157 60%,#233b67 100%); color:#e9effb; box-shadow:8px 0 28px #182c4c12; }
    .sidebar-top { display:flex; align-items:center; justify-content:space-between; gap:.5rem; padding:.2rem .15rem 1.8rem; }
    .platform-brand { min-width:0; display:flex; align-items:center; gap:.65rem; color:#fff; text-decoration:none; }
    .platform-mark { width:2.55rem; height:2.55rem; flex:0 0 2.55rem; display:grid; place-items:center; border-radius:.8rem; background:#fff; color:#1468cf; box-shadow:0 5px 16px #071a3b4a; }
    .platform-mark svg { width:2.05rem; height:2.05rem; }
    .brand-copy { min-width:0; display:grid; gap:.22rem; }
    .brand-copy strong { color:#fff; font-size:.96rem; font-weight:800; letter-spacing:-.04em; white-space:nowrap; }
    .brand-copy em { color:#ffb342; font-style:normal; }
    .brand-copy small { color:#9baecc; font-size:.55rem; font-weight:750; letter-spacing:.15em; }
    .sidebar-toggle { width:1.85rem; height:1.85rem; flex:0 0 1.85rem; display:grid; place-items:center; border:1px solid #ffffff24; border-radius:.55rem; background:#ffffff0d; color:#ced8eb; cursor:pointer; transition:background .15s,color .15s; }
    .sidebar-toggle:hover { background:#ffffff1c; color:#fff; }
    .sidebar-toggle svg { width:1rem; height:1rem; fill:none; stroke:currentColor; stroke-width:1.8; stroke-linecap:round; stroke-linejoin:round; transition:transform .2s; }
    .sidebar-collapsed .sidebar-toggle svg { transform:rotate(180deg); }
    .sidebar-group { min-height:0; }
    .nav-caption { margin:0 .7rem .6rem; color:#8294b4; font-size:.57rem; font-weight:800; letter-spacing:.16em; }
    .platform-sidebar nav { display:grid; gap:.34rem; }
    .nav-link { min-height:2.75rem; position:relative; display:flex; align-items:center; gap:.75rem; padding:0 .75rem; border-radius:.62rem; color:#c4cfe2; text-decoration:none; font-size:.77rem; font-weight:600; transition:background .16s,color .16s,transform .16s; }
    .nav-link:hover { background:#ffffff10; color:#fff; transform:translateX(2px); }
    .nav-link.active { background:linear-gradient(105deg,#2077e7,#318afa); color:#fff; box-shadow:0 7px 18px #1471ed43; }
    .nav-icon { width:1.25rem; height:1.25rem; flex:0 0 1.25rem; display:grid; place-items:center; color:#b7c5df; }
    .nav-icon svg { width:1.14rem; height:1.14rem; fill:none; stroke:currentColor; stroke-width:1.7; stroke-linecap:round; stroke-linejoin:round; }
    .nav-link.active .nav-icon { color:#fff; }
    .nav-label { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .nav-count { min-width:1.35rem; margin-left:auto; padding:.15rem .35rem; border-radius:.4rem; background:#ffffff13; color:#c4d5f1; font-size:.63rem; text-align:center; }
    .nav-chevron { margin-left:auto; color:#8193b2; font-size:.85rem; }
    .sidebar-bottom { display:grid; gap:.7rem; margin-top:auto; }
    .sidebar-footnote { min-height:2.4rem; display:flex; align-items:center; gap:.6rem; padding:0 .7rem; border:1px solid #ffffff10; border-radius:.6rem; color:#a9bad6; font-size:.62rem; }
    .footnote-mark { width:.72rem; flex:0 0 .72rem; color:#ffb342; font-size:.82rem; text-align:center; }
    .sidebar-signout { min-height:2.6rem; display:flex; align-items:center; gap:.75rem; padding:0 .75rem; border:1px solid #ffffff15; border-radius:.62rem; background:#ffffff08; color:#cbd6e8; text-align:left; font:inherit; font-size:.76rem; cursor:pointer; }
    .sidebar-signout:hover { border-color:#fc718133; background:#fc718311; color:#ffaaaa; }
    .sidebar-collapsed .sidebar-top { flex-direction:column; padding-bottom:1.45rem; }
    .sidebar-collapsed .platform-brand { justify-content:center; }
    .sidebar-collapsed .brand-copy,.sidebar-collapsed .nav-caption,.sidebar-collapsed .nav-label,.sidebar-collapsed .nav-count,.sidebar-collapsed .nav-chevron,.sidebar-collapsed .sidebar-footnote { display:none; }
    .sidebar-collapsed .platform-sidebar nav { gap:.55rem; }
    .sidebar-collapsed .nav-link,.sidebar-collapsed .sidebar-signout { justify-content:center; padding:0; }
    .sidebar-collapsed .nav-icon { width:1.35rem; height:1.35rem; flex-basis:1.35rem; }
    .sidebar-collapsed .sidebar-signout { border-color:transparent; background:transparent; }
    .platform-main { min-width:0; }
    .topbar { min-height:5rem; display:flex; align-items:center; justify-content:space-between; gap:1rem; padding:.8rem clamp(1.2rem,3vw,2.5rem); border-bottom:1px solid #e3eaf5; background:#fff; }
    .topbar-kicker { color:#8290a9; font-size:.57rem; font-weight:750; letter-spacing:.12em; }
    .topbar h1 { margin:.22rem 0 0; color:#142548; font-size:1.15rem; font-weight:800; letter-spacing:-.035em; }
    .topbar-user { display:flex; align-items:center; gap:.55rem; color:#344766; }
    .user-avatar { width:2.3rem; height:2.3rem; display:grid; place-items:center; border:2px solid #e1e7ff; border-radius:50%; background:linear-gradient(135deg,#6868de,#9275f4); color:#fff; font-size:.65rem; font-weight:800; }
    .topbar-user>span:nth-child(2) { display:grid; gap:.1rem; }
    .topbar-user strong { font-size:.69rem; }
    .topbar-user small { color:#8996aa; font-size:.58rem; }
    .user-menu-mark { color:#8391a8; font-size:.95rem; }
    .page-content { width:min(100%,1680px); margin:0 auto; padding:clamp(1rem,2.3vw,2rem); }
    .welcome-row { display:flex; align-items:flex-end; justify-content:space-between; gap:1rem; margin:0 0 1.05rem; }
    .eyebrow { margin:0 0 .28rem; color:#4278cb; font-size:.57rem; font-weight:850; letter-spacing:.14em; }
    .welcome-row h2 { margin:0; color:#17294c; font-size:1.34rem; font-weight:800; letter-spacing:-.04em; }
    .welcome-row p:last-child { margin:.25rem 0 0; color:#7d8ba4; font-size:.72rem; }
    .primary-action,.submit-button { min-height:2.55rem; display:inline-flex; align-items:center; justify-content:center; gap:.45rem; padding:0 1rem; border:0; border-radius:.65rem; background:linear-gradient(105deg,#176bd0,#308af2); color:#fff; text-decoration:none; font:inherit; font-size:.7rem; font-weight:750; box-shadow:0 6px 15px #2678e12c; cursor:pointer; }
    .primary-action>span { font-size:1.1rem; line-height:1; }
    .stats-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:.75rem; margin-bottom:1rem; }
    .stat-card { min-width:0; min-height:6.2rem; display:flex; align-items:center; gap:.8rem; padding:.9rem; border:1px solid #e5ebf5; border-radius:.86rem; background:#fff; box-shadow:0 5px 18px #1a386509; }
    .stat-icon { width:2.65rem; height:2.65rem; flex:0 0 2.65rem; display:grid; place-items:center; border-radius:.78rem; background:#e9f1ff; color:#2577e5; }
    .stat-icon svg { width:1.35rem; height:1.35rem; fill:none; stroke:currentColor; stroke-width:1.75; stroke-linecap:round; stroke-linejoin:round; }
    .active-stat .stat-icon { background:#e5f8ef; color:#0aa66b; }
    .provisioning-stat .stat-icon { background:#f0eaff; color:#8250e8; }
    .issue-stat .stat-icon { background:#fff2df; color:#ed9b19; }
    .stat-card>div { min-width:0; display:grid; gap:.1rem; }
    .stat-card small { color:#74819a; font-size:.64rem; }
    .stat-card strong { color:#182b4e; font-size:1.35rem; font-weight:850; letter-spacing:-.035em; }
    .stat-caption { overflow:hidden; color:#97a2b3; text-overflow:ellipsis; white-space:nowrap; font-size:.55rem; }
    .dashboard-grid { display:grid; grid-template-columns:minmax(0,1.2fr) minmax(17rem,.95fr) minmax(13rem,.73fr); gap:.8rem; align-items:stretch; margin-bottom:1rem; }
    .surface { min-width:0; border:1px solid #e4eaf4; border-radius:.9rem; background:#fff; box-shadow:0 6px 22px #1a386509; }
    .growth-panel,.recent-panel { padding:1rem; }
    .panel-heading { display:flex; align-items:flex-start; justify-content:space-between; gap:.8rem; }
    .panel-heading h3 { margin:0; color:#1d3155; font-size:.9rem; font-weight:800; letter-spacing:-.02em; }
    .period-chip { padding:.36rem .5rem; border:1px solid #e3eaf5; border-radius:.5rem; color:#566b8e; font-size:.57rem; white-space:nowrap; }
    .period-chip b { margin-left:.5rem; color:#93a2ba; font-weight:500; }
    .chart-summary { display:flex; align-items:baseline; gap:.5rem; margin:1rem 0 .5rem; }
    .chart-summary strong { color:#1b3767; font-size:1.55rem; font-weight:850; letter-spacing:-.04em; }
    .chart-summary span { color:#8a97ac; font-size:.6rem; }
    .bar-chart { height:9rem; display:grid; grid-template-columns:repeat(6,minmax(0,1fr)); gap:.55rem; padding:.65rem .25rem .25rem; border-bottom:1px solid #e9eef6; background:repeating-linear-gradient(to bottom,transparent 0,transparent 2.17rem,#edf1f7 2.2rem,#edf1f7 2.25rem); }
    .chart-column { min-width:0; display:grid; grid-template-rows:.9rem 1fr 1rem; justify-items:center; align-items:end; gap:.2rem; }
    .bar-value { color:#8a98ae; font-size:.56rem; }
    .bar-track { width:min(2rem,72%); height:100%; display:flex; align-items:flex-end; overflow:hidden; border-radius:.38rem .38rem 0 0; background:#edf3ff; }
    .bar-fill { width:100%; min-height:.18rem; border-radius:.38rem .38rem 0 0; background:linear-gradient(180deg,#56a3ff,#2776e4); box-shadow:0 4px 12px #2678e12b; transition:height .35s ease; }
    .chart-column small { color:#78869d; font-size:.56rem; }
    .chart-footnote { display:flex; align-items:center; gap:.38rem; margin:.72rem 0 0; color:#72819a; font-size:.56rem; }
    .chart-legend-dot { width:.42rem; height:.42rem; border-radius:50%; background:#3389f4; }
    .chart-footnote-note { margin-left:auto; color:#a0aabc; font-size:.52rem; }
    .recent-panel { display:flex; flex-direction:column; }
    .text-link { color:#2376da; text-decoration:none; font-size:.61rem; font-weight:700; white-space:nowrap; }
    .recent-list { display:grid; gap:.15rem; margin-top:.62rem; }
    .recent-school { min-width:0; min-height:3.15rem; display:flex; align-items:center; gap:.48rem; border-bottom:1px solid #edf1f7; }
    .recent-school:last-child { border-bottom:0; }
    .school-avatar,.directory-avatar { width:1.9rem; height:1.9rem; flex:0 0 1.9rem; display:grid; place-items:center; border-radius:.58rem; background:#e8f1ff; color:#3f77c8; font-size:.69rem; font-weight:800; }
    .recent-school-info { min-width:0; flex:1; display:grid; gap:.12rem; }
    .recent-school-info strong { overflow:hidden; color:#263a5d; text-overflow:ellipsis; white-space:nowrap; font-size:.61rem; }
    .recent-school-info small { overflow:hidden; color:#98a3b5; text-overflow:ellipsis; white-space:nowrap; font-size:.53rem; }
    .status-chip { max-width:5.8rem; overflow:hidden; padding:.25rem .38rem; border-radius:999px; background:#f1f3f7; color:#647188; font-size:.49rem; font-weight:800; text-overflow:ellipsis; white-space:nowrap; }
    .status-chip.active { background:#e8f7ef; color:#178151; }
    .empty-recent { min-height:9.2rem; display:grid; align-content:center; justify-items:center; gap:.3rem; color:#98a5b7; text-align:center; }
    .empty-recent>span { color:#6f9bd4; font-size:1.5rem; }
    .empty-recent strong { color:#526580; font-size:.72rem; }
    .empty-recent small { font-size:.57rem; }
    .network-card { position:relative; min-width:0; overflow:hidden; padding:1rem; border:1px solid #dce5ff; border-radius:.9rem; background:linear-gradient(150deg,#f0efff 0%,#e5eaff 55%,#dbe7ff 100%); box-shadow:0 6px 22px #273d8110; }
    .network-glow { position:absolute; top:-3rem; right:-3rem; width:9rem; height:9rem; border-radius:50%; background:#fff8; filter:blur(1px); }
    .network-kicker,.network-card h3,.network-card>p:not(.network-kicker),.network-action { position:relative; z-index:1; }
    .network-kicker { margin:.2rem 0 .55rem; color:#6e67c3; font-size:.5rem; font-weight:850; letter-spacing:.12em; }
    .network-card h3 { margin:0; color:#1b2f62; font-size:1.18rem; font-weight:850; line-height:1.13; letter-spacing:-.04em; }
    .network-card>p:not(.network-kicker) { max-width:13rem; margin:.45rem 0 .8rem; color:#6878a4; font-size:.6rem; line-height:1.5; }
    .network-action { display:inline-flex; align-items:center; gap:.6rem; min-height:1.85rem; padding:0 .62rem; border-radius:.48rem; background:#6859df; color:#fff; text-decoration:none; font-size:.56rem; font-weight:750; box-shadow:0 4px 10px #6154d53a; }
    .campus-art { position:absolute; right:.15rem; bottom:.1rem; width:100%; max-height:5.3rem; }
    .management-grid { display:grid; grid-template-columns:minmax(0,1.25fr) minmax(19rem,.75fr); gap:.8rem; align-items:start; }
    .schools-panel,.registration-panel { padding:1rem; }
    .panel-subtitle { display:block; margin-top:.25rem; color:#8a97ac; font-size:.57rem; }
    .quiet-button { min-height:1.9rem; padding:0 .55rem; border:1px solid #e2e9f4; border-radius:.48rem; background:#fff; color:#536985; font:inherit; font-size:.57rem; font-weight:700; cursor:pointer; }
    .quiet-button:disabled { opacity:.6; cursor:wait; }
    .quiet-button span { margin-left:.2rem; color:#4388e3; font-size:.76rem; }
    .school-directory { display:grid; margin-top:.75rem; }
    .directory-row { min-width:0; min-height:3.25rem; display:grid; grid-template-columns:auto minmax(8rem,1fr) minmax(5rem,.55fr) auto auto; align-items:center; gap:.7rem; border-top:1px solid #edf1f7; }
    .directory-avatar { background:#f0edff; color:#7656ca; }
    .directory-school { min-width:0; display:grid; gap:.1rem; }
    .directory-school strong,.directory-school small { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .directory-school strong { color:#2c3f61; font-size:.63rem; }
    .directory-school small { color:#8d9ab0; font-size:.53rem; }
    .directory-plan { color:#65758e; font-size:.56rem; }
    .directory-row time { color:#8c98ab; font-size:.53rem; white-space:nowrap; }
    .empty-directory { min-height:8rem; display:grid; align-content:center; justify-items:center; gap:.35rem; color:#90a0b8; text-align:center; }
    .empty-directory>span { color:#5d91d8; font-size:1.6rem; }
    .empty-directory strong { color:#4b607e; font-size:.75rem; }
    .empty-directory small { font-size:.59rem; }
    .registration-heading { display:flex; align-items:center; gap:.65rem; }
    .registration-icon { width:2.15rem; height:2.15rem; display:grid; place-items:center; border-radius:.62rem; background:#eaf2ff; color:#307ce0; font-size:1.2rem; font-weight:500; }
    .registration-heading .eyebrow { margin-bottom:.15rem; }
    .registration-heading h3 { margin:0; color:#1d3155; font-size:.9rem; }
    .registration-intro { margin:.55rem 0 .8rem; color:#8794a9; font-size:.59rem; line-height:1.45; }
    form { display:grid; gap:.62rem; }
    label { min-width:0; display:grid; gap:.3rem; color:#63738d; font-size:.57rem; font-weight:700; }
    label small { display:inline; color:#929db0; font-size:.52rem; font-weight:500; }
    .form-control { width:100%; min-width:0; min-height:2.15rem; padding:.48rem .6rem; border:1px solid #dfe6f0; border-radius:.48rem; background:#fbfcfe; color:#2a3e62; font:inherit; font-size:.6rem; outline:none; }
    .form-control:focus { border-color:#75a9ed; background:#fff; box-shadow:0 0 0 3px #2c7de51a; }
    .form-control::placeholder { color:#a5afc0; }
    .form-row { display:grid; grid-template-columns:1fr 1fr; gap:.55rem; }
    .submit-button { width:100%; min-height:2.35rem; margin-top:.12rem; font-size:.62rem; }
    .submit-button:disabled { opacity:.65; cursor:wait; }
    .result-card { display:grid; gap:.38rem; margin-top:.75rem; padding:.7rem; border:1px solid #d8eadd; border-radius:.58rem; background:#f2faf4; color:#45624e; font-size:.58rem; }
    .result-card strong { color:#267147; }
    .result-card code { overflow-wrap:anywhere; color:#294768; font-size:.55rem; }
    .error-banner { display:flex; align-items:center; justify-content:space-between; gap:1rem; margin:0 0 .8rem; padding:.7rem .85rem; border:1px solid #f2d0cc; border-radius:.65rem; background:#fff5f3; color:#a8463d; font-size:.68rem; }
    .error-banner button { width:1.5rem; height:1.5rem; border:0; background:transparent; color:inherit; font-size:1rem; cursor:pointer; }
    .loading-card { min-height:5rem; display:grid; place-items:center; margin-bottom:1rem; border:1px dashed #c9d8ec; border-radius:.85rem; color:#71839e; font-size:.7rem; }
    @media(max-width:1380px) { .dashboard-grid { grid-template-columns:minmax(0,1.1fr) minmax(16rem,.9fr); } .network-card { grid-column:1/-1; min-height:10rem; } .campus-art { right:.8rem; bottom:-.1rem; width:15rem; max-height:8.3rem; } .network-card>p:not(.network-kicker) { max-width:16rem; } }
    @media(max-width:1050px) { .management-grid { grid-template-columns:1fr; } .registration-panel form { grid-template-columns:1fr 1fr; align-items:end; } .registration-panel form>label:first-child,.registration-panel form>label:nth-last-of-type(1),.submit-button { grid-column:1/-1; } }
    @media(max-width:820px) { .platform-layout,.platform-layout.sidebar-collapsed { --rail-width:1fr; grid-template-columns:1fr; } .platform-sidebar { position:relative; height:auto; overflow:visible; padding:.65rem .8rem .55rem; } .sidebar-top { padding:0 0 .55rem; } .sidebar-toggle { display:none; } .platform-sidebar nav { display:flex; gap:.25rem; overflow-x:auto; padding:.1rem 0; } .nav-caption { display:none; } .nav-link { min-height:2.25rem; flex:0 0 auto; padding:0 .62rem; font-size:.65rem; } .nav-count,.nav-chevron { display:none; } .sidebar-bottom { position:absolute; top:.72rem; right:.8rem; margin:0; } .sidebar-footnote { display:none; } .sidebar-signout { min-height:1.95rem; padding:0 .55rem; border:1px solid #ffffff22; border-radius:.5rem; font-size:.62rem; } .platform-layout.sidebar-collapsed .brand-copy,.platform-layout.sidebar-collapsed .nav-caption,.platform-layout.sidebar-collapsed .nav-label { display:initial; } .platform-layout.sidebar-collapsed .nav-link { justify-content:flex-start; padding:0 .62rem; } }
    @media(max-width:650px) { .page-content { padding:1rem .75rem; } .topbar { min-height:4.3rem; padding:.65rem .8rem; } .topbar-kicker { font-size:.5rem; } .topbar h1 { font-size:.95rem; } .topbar-user>span:nth-child(2),.user-menu-mark { display:none; } .user-avatar { width:2rem; height:2rem; } .welcome-row { align-items:flex-start; flex-direction:column; } .welcome-row h2 { font-size:1.17rem; } .primary-action { min-height:2.25rem; } .stats-grid { grid-template-columns:repeat(2,minmax(0,1fr)); gap:.55rem; } .stat-card { min-height:5.4rem; gap:.55rem; padding:.65rem; } .stat-icon { width:2.15rem; height:2.15rem; flex-basis:2.15rem; } .stat-icon svg { width:1.1rem; height:1.1rem; } .stat-card small { font-size:.56rem; } .stat-card strong { font-size:1.15rem; } .stat-caption { font-size:.49rem; } .dashboard-grid { grid-template-columns:1fr; } .network-card { grid-column:auto; min-height:12rem; } .campus-art { width:13rem; max-height:7.2rem; } .directory-row { grid-template-columns:auto minmax(0,1fr) auto; gap:.45rem; padding:.35rem 0; } .directory-plan { display:none; } .directory-row time { display:none; } .directory-row .status-chip { justify-self:end; } .registration-panel form { grid-template-columns:1fr; } .registration-panel form>label:first-child,.registration-panel form>label:nth-last-of-type(1),.submit-button { grid-column:auto; } }
    @media(max-width:420px) { .sidebar-signout .nav-label { display:none; } .sidebar-signout { width:2rem; justify-content:center; padding:0; } .platform-sidebar { padding-right:3.2rem; } .topbar { gap:.45rem; } .bar-chart { gap:.25rem; } .chart-footnote-note { font-size:.45rem; } .form-row { grid-template-columns:1fr; } }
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
    } catch {
      this.error = 'Platform information could not be loaded.';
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

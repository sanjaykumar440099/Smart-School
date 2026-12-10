import { HttpClient } from '@angular/common/http';
import { DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';
import { TenantBrandingService } from '../../core/tenant/tenant-branding.service';

interface SchoolDashboardData {
  school: { id: string; name: string; slug: string; status: string };
  role: string;
  permissions: string[];
  enabledModules: string[];
}

interface SchoolDashboardSnapshot {
  students: { active: number };
  staff: { active: number };
  attendance: { rate: number | null };
  fees: { outstanding: number };
}

interface SchoolMemberRow {
  status: string;
  user: { id: string; email: string; firstName: string; lastName: string; isActive?: boolean };
  role: { code: string; displayName: string };
}

interface PortalGuardian {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string;
  linkedAccounts: { id: string; platformUserId: string; createdAt: string }[];
  students: { id: string; admissionNumber: string; firstName: string; lastName: string }[];
}

interface PortalLeaveRequest {
  id: string;
  fromDate: string;
  toDate: string;
  reason: string;
  createdAt: string;
  student: {
    id: string;
    admissionNumber: string;
    firstName: string;
    lastName: string;
    guardians: { guardian: { firstName: string; lastName: string; email: string | null; phone: string } }[];
    enrollments: { section: { name: string; schoolClass: { name: string } }; academicYear: { name: string; isCurrent: boolean } }[];
  };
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
  imports: [DatePipe, FormsModule, RouterLink, RouterLinkActive],
  template: `
    <main class="admin-layout">
      <aside class="admin-sidebar">
        <a class="school-brand" routerLink="/school/dashboard" aria-label="School dashboard">
          @if (branding.branding().logoUrl; as logoUrl) { <img [src]="logoUrl" [alt]="school?.name + ' logo'" /> }
          @else { <span class="brand-mark" aria-hidden="true">S</span> }
          <span><strong>{{ school?.name ?? branding.schoolName() }}</strong><small>School workspace</small></span>
        </a>
        <p class="nav-heading">WORKSPACE</p>
        <nav aria-label="School navigation">
          <a routerLink="/school/dashboard" routerLinkActive="selected" [routerLinkActiveOptions]="{ exact: true }"><span aria-hidden="true">⌂</span> Dashboard</a>
          <a routerLink="/school/students" routerLinkActive="selected"><span aria-hidden="true">▣</span> Students</a>
          <a routerLink="/school/staff" routerLinkActive="selected"><span aria-hidden="true">♙</span> Teachers &amp; staff</a>
          <a routerLink="/school/attendance" routerLinkActive="selected"><span aria-hidden="true">◷</span> Attendance</a>
          <a routerLink="/school/fees" routerLinkActive="selected"><span aria-hidden="true">₹</span> Fees</a>
          <a routerLink="/school/examinations" routerLinkActive="selected"><span aria-hidden="true">▤</span> Examinations</a>
          <a routerLink="/school/learning" routerLinkActive="selected"><span aria-hidden="true">▧</span> Homework</a>
          @if (canManageCommunications) { <a routerLink="/school/communications" routerLinkActive="selected"><span aria-hidden="true">✉</span> Communications</a> }
          @if (canViewAnalytics) { <a routerLink="/school/analytics" routerLinkActive="selected"><span aria-hidden="true">▥</span> Reports</a> }
          @if (canManageTransport) { <a routerLink="/school/transport" routerLinkActive="selected"><span aria-hidden="true">↗</span> Transport</a> }
          @if (canManageLibrary) { <a routerLink="/school/library" routerLinkActive="selected"><span aria-hidden="true">▤</span> Library</a> }
          @if (canManageInventory) { <a routerLink="/school/inventory" routerLinkActive="selected"><span aria-hidden="true">◫</span> Inventory</a> }
          <a routerLink="/school/billing" routerLinkActive="selected"><span aria-hidden="true">◉</span> Plan &amp; billing</a>
        </nav>
        <button class="sidebar-signout" (click)="logout()"><span aria-hidden="true">↪</span> Sign out</button>
      </aside>

      <section class="admin-workspace">
        <header class="admin-header">
          <div><p class="breadcrumb">Workspace <span>/</span> Dashboard</p><h1>{{ school?.name ?? branding.schoolName() }}</h1></div>
          @if (role) { <span class="role-chip">{{ role }}</span> }
        </header>
        <div class="workspace-content">
          @if (loading) { <p class="status-message">Loading school workspace…</p> }
          @if (error) { <p class="alert alert-danger" role="alert">{{ error }}</p> }

          @if (school) {
            <section class="overview-heading" id="school-overview">
              <div><p class="eyebrow">SCHOOL OVERVIEW</p><h2>Welcome to {{ school.name }}</h2><p>Your school workspace at a glance.</p></div>
              <span class="school-status"><i></i>{{ school.status }}</span>
            </section>

            @if (snapshot; as overview) {
              <section class="metric-grid" aria-label="School overview metrics">
                <article><span class="metric-icon blue">♙</span><div><small>Active students</small><strong>{{ formatNumber(overview.students.active) }}</strong></div></article>
                <article><span class="metric-icon violet">♟</span><div><small>Active teachers &amp; staff</small><strong>{{ formatNumber(overview.staff.active) }}</strong></div></article>
                <article><span class="metric-icon green">▦</span><div><small>Attendance this month</small><strong>{{ overview.attendance.rate === null ? '—' : (overview.attendance.rate.toFixed(1) + '%') }}</strong></div></article>
                <article><span class="metric-icon amber">₹</span><div><small>Outstanding fees</small><strong>{{ formatCurrency(overview.fees.outstanding) }}</strong></div></article>
              </section>
            } @else {
              <section class="metric-grid compact-metrics" aria-label="School account overview">
                <article><span class="metric-icon green">✓</span><div><small>Account status</small><strong>{{ school.status }}</strong></div></article>
                <article><span class="metric-icon blue">♙</span><div><small>Your role</small><strong>{{ role }}</strong></div></article>
                <article><span class="metric-icon violet">▦</span><div><small>Enabled modules</small><strong>{{ enabledModules.length }}</strong></div></article>
              </section>
            }

            <section class="module-section" aria-labelledby="module-heading">
              <div class="section-heading"><div><p class="eyebrow">QUICK ACCESS</p><h2 id="module-heading">School modules</h2></div><span>{{ enabledModules.length }} enabled</span></div>
              <div class="module-grid">
                <a class="module-card" routerLink="/school/students"><span class="module-icon blue">♙</span><span><strong>Students</strong><small>Admissions and student records</small></span><b aria-hidden="true">→</b></a>
                <a class="module-card" routerLink="/school/staff"><span class="module-icon violet">♟</span><span><strong>Teachers &amp; staff</strong><small>Team, subjects and assignments</small></span><b aria-hidden="true">→</b></a>
                <a class="module-card" routerLink="/school/attendance"><span class="module-icon green">◷</span><span><strong>Attendance</strong><small>Class registers and reports</small></span><b aria-hidden="true">→</b></a>
                <a class="module-card" routerLink="/school/examinations"><span class="module-icon amber">▤</span><span><strong>Examinations</strong><small>Schedules, marks and results</small></span><b aria-hidden="true">→</b></a>
                <a class="module-card" routerLink="/school/learning"><span class="module-icon blue">▧</span><span><strong>Homework &amp; learning</strong><small>Classwork and submissions</small></span><b aria-hidden="true">→</b></a>
                <a class="module-card" routerLink="/school/fees"><span class="module-icon amber">₹</span><span><strong>Fee management</strong><small>Invoices and payments</small></span><b aria-hidden="true">→</b></a>
              </div>
            </section>
          }

      @if (canManageMembers) {
        <section class="settings-card members-card">
          <div class="settings-heading"><div><p class="eyebrow">SCHOOL ACCESS</p><h2>Members and finance roles</h2></div><span class="preview-pill">{{ members.length }} members</span></div>
          <div class="member-list">@for (member of members; track member.user.id) { <article><div><strong>{{ member.user.firstName }} {{ member.user.lastName }}</strong><small>{{ member.user.email }}</small></div><span>{{ member.role.displayName }} · {{ member.status }}</span></article> }</div>
          <form (ngSubmit)="addMember()">
            <h3>Add a school member</h3>
            @if (memberForm.roleCode === 'PARENT') { <p class="field-hint">Create a Parent account, then link it below to a guardian record with the same email address.</p> }
            @else if (memberForm.roleCode === 'TEACHER') { <p class="field-hint">Create an active teaching staff profile first. The email must match the profile; teachers can then sign in to the mobile app and access only their assigned classes and subjects.</p> }
            @else { <p class="field-hint">Finance Clerks can manage fee records and request refunds. A School Admin must approve each request from a different account.</p> }
            <label>Email<input class="form-control" type="email" name="memberEmail" required maxlength="320" [(ngModel)]="memberForm.email" /></label>
            <div class="settings-row"><label>First name<input class="form-control" name="memberFirstName" required maxlength="100" [(ngModel)]="memberForm.firstName" /></label><label>Last name<input class="form-control" name="memberLastName" required maxlength="100" [(ngModel)]="memberForm.lastName" /></label></div>
            <label>School role<select class="form-select" name="memberRole" [(ngModel)]="memberForm.roleCode"><option value="FINANCE_CLERK">Finance Clerk</option><option value="PARENT">Parent</option><option value="TEACHER">Teacher</option><option value="SCHOOL_ADMIN">School Admin</option></select></label>
            <label>Initial password <span class="field-hint">Required for a new account; existing accounts keep their current password. Use at least 16 characters.</span><input class="form-control" type="password" name="memberPassword" minlength="16" maxlength="128" [(ngModel)]="memberForm.initialPassword" autocomplete="new-password" /></label>
            @if (memberSuccess) { <p class="success-message" role="status">{{ memberSuccess }}</p> }
            <button class="btn btn-primary" type="submit" [disabled]="memberSaving">{{ memberSaving ? 'Adding…' : 'Add member' }}</button>
          </form>
        </section>
      }

      @if (canManagePortal) {
        <section class="settings-card family-access-card">
          <div class="settings-heading"><div><p class="eyebrow">PARENT PORTAL</p><h2>Family access</h2></div><span class="preview-pill">{{ portalGuardians.length }} guardians</span></div>
          <p class="field-hint">Create a Parent school account above, then link it to the guardian record. The account email must match the guardian email on file.</p>
          <form class="family-link-form" (ngSubmit)="linkGuardian()">
            <label>Guardian<select class="form-select" name="portalGuardian" required [(ngModel)]="portalLinkForm.guardianId"><option value="">Choose guardian</option>@for (guardian of portalGuardians; track guardian.id) { <option [value]="guardian.id" [disabled]="!guardian.email">{{ guardian.firstName }} {{ guardian.lastName }} · {{ guardian.email || 'Add guardian email first' }}</option> }</select></label>
            <label>Parent account<select class="form-select" name="portalParent" required [(ngModel)]="portalLinkForm.parentUserId"><option value="">Choose matching account</option>@for (member of matchingParentAccounts(); track member.user.id) { <option [value]="member.user.id">{{ member.user.firstName }} {{ member.user.lastName }} · {{ member.user.email }}</option> }</select></label>
            <button class="btn btn-primary" type="submit" [disabled]="portalLinkSaving || !portalLinkForm.guardianId || !portalLinkForm.parentUserId">{{ portalLinkSaving ? 'Linking…' : 'Grant family access' }}</button>
          </form>
          <div class="portal-guardian-list">@for (guardian of portalGuardians; track guardian.id) { <article><div><strong>{{ guardian.firstName }} {{ guardian.lastName }}</strong><small>{{ guardian.email || guardian.phone }} · {{ guardian.students.length }} linked student{{ guardian.students.length === 1 ? '' : 's' }}</small><small class="student-names">@for (student of guardian.students; track student.id) { {{ student.firstName }} {{ student.lastName }}@if (!$last) {, } }</small></div><div class="portal-links">@for (link of guardian.linkedAccounts; track link.id) { <span>{{ parentAccountName(link.platformUserId) }} <button type="button" (click)="unlinkGuardian(link.id)" [disabled]="portalLinkSaving" [attr.aria-label]="'Remove access for ' + guardian.firstName">Remove</button></span> } @if (!guardian.linkedAccounts.length) { <small class="unlinked">No parent account linked</small> }</div></article> }</div>
        </section>
      }

      @if (canManagePortal) {
        <section class="settings-card portal-leave-card">
          <div class="settings-heading"><div><p class="eyebrow">ATTENDANCE FOLLOW-UP</p><h2>Parent leave requests</h2></div><span class="preview-pill">{{ portalLeaveRequests.length }} pending</span></div>
          <p class="field-hint">Review requests submitted for linked students. Approval records the decision; it does not change attendance automatically.</p>
          @if (!portalLeaveRequests.length) { <p class="empty-portal">There are no pending leave requests.</p> }
          <div class="portal-leave-list">@for (request of portalLeaveRequests; track request.id) {
            <article><div class="leave-request-heading"><div><strong>{{ request.student.firstName }} {{ request.student.lastName }} <span class="field-hint">{{ request.student.admissionNumber }}</span></strong><small>{{ request.fromDate | date:'mediumDate':'UTC' }} – {{ request.toDate | date:'mediumDate':'UTC' }} · {{ request.student.enrollments[0]?.section?.schoolClass?.name || 'Class not assigned' }} {{ request.student.enrollments[0]?.section?.name || '' }}</small></div><small>Requested {{ request.createdAt | date:'mediumDate' }}</small></div>
              <p class="leave-reason">{{ request.reason }}</p>
              @if (request.student.guardians[0]?.guardian; as guardian) { <small class="field-hint">Family contact: {{ guardian.firstName }} {{ guardian.lastName }} · {{ guardian.email || guardian.phone }}</small> }
              <label class="review-note-label">Review note (optional)<input class="form-control" [name]="'reviewNote-' + request.id" maxlength="1000" [(ngModel)]="portalReviewNotes[request.id]" /></label>
              <div class="leave-actions"><button type="button" class="btn btn-primary" [disabled]="reviewingLeaveId === request.id" (click)="reviewLeaveRequest(request, 'APPROVED')">Approve</button><button type="button" class="btn btn-outline-danger" [disabled]="reviewingLeaveId === request.id" (click)="reviewLeaveRequest(request, 'REJECTED')">Reject</button></div>
            </article>
          }</div>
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
        </div>
      </section>
    </main>
  `,
  styles: [`
    .admin-layout { min-height:100vh; display:grid; grid-template-columns:238px minmax(0,1fr); background:#f5f8f5; color:var(--ss-ink); }
    .admin-sidebar { position:sticky; top:0; height:100vh; display:flex; flex-direction:column; overflow:auto; padding:1.1rem .85rem .8rem; background:#103d2c; color:#eaf4ed; }
    .school-brand { display:flex; align-items:center; gap:.65rem; min-height:3.2rem; padding:.2rem .3rem 1.25rem; color:#fff; text-decoration:none; }
    .school-brand img,.brand-mark { width:2.5rem; height:2.5rem; flex:0 0 2.5rem; object-fit:contain; border-radius:.75rem; background:#fff; }
    .brand-mark { display:grid; place-items:center; background:#d9f0df; color:#175337; font-size:1.2rem; font-weight:850; }
    .school-brand>span:last-child { min-width:0; }
    .school-brand strong,.school-brand small { display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
    .school-brand strong { font-size:.88rem; font-weight:750; }
    .school-brand small { margin-top:.15rem; color:#a7c4b2; font-size:.66rem; }
    .nav-heading { margin:.35rem .65rem .55rem; color:#85a794; font-size:.62rem; font-weight:800; letter-spacing:.14em; }
    .admin-sidebar nav { display:grid; gap:.25rem; }
    .admin-sidebar nav a { min-height:2.45rem; display:flex; align-items:center; gap:.7rem; padding:0 .7rem; border-radius:.55rem; color:#c5dbcc; text-decoration:none; font-size:.76rem; font-weight:550; transition:background .15s,color .15s; }
    .admin-sidebar nav a>span { width:1.15rem; color:#b5d6be; text-align:center; font-size:.95rem; }
    .admin-sidebar nav a:hover,.admin-sidebar nav a.selected { background:#dcf1e2; color:#16472f; font-weight:750; }
    .admin-sidebar nav a:hover>span,.admin-sidebar nav a.selected>span { color:#1b6940; }
    .sidebar-signout { min-height:2.7rem; display:flex; align-items:center; gap:.7rem; margin-top:auto; padding:.5rem .65rem .1rem; border:0; border-top:1px solid #315a45; background:transparent; color:#e8f2eb; text-align:left; font:inherit; font-size:.76rem; cursor:pointer; }
    .admin-workspace { min-width:0; }
    .admin-header,.settings-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
    .admin-header { min-height:4.7rem; padding:.75rem clamp(1.2rem,3vw,2.8rem); border-bottom:1px solid #e9eee9; background:#fff; }
    .breadcrumb { margin:0 0 .15rem; color:#87958b; font-size:.65rem; }
    .breadcrumb span { padding:0 .35rem; color:#c4cdc6; }
    h1,h2 { margin:0; font-weight:800; }
    h1 { font-size:1.1rem; }
    h2 { font-size:1.2rem; }
    .role-chip { padding:.4rem .7rem; border-radius:999px; background:#edf6ef; color:#427452; font-size:.66rem; font-weight:750; }
    .workspace-content { width:min(100%,1500px); margin:auto; padding:clamp(1.1rem,2.6vw,2.3rem); }
    .overview-heading,.section-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
    .overview-heading { margin:0 0 1rem; }
    .overview-heading h2 { color:#183b28; font-size:1.45rem; letter-spacing:-.035em; }
    .overview-heading>div>p:last-child { margin:.3rem 0 0; color:#819087; font-size:.78rem; }
    .eyebrow { margin:0 0 .4rem; color:#4a8a5d; font-size:.64rem; font-weight:800; letter-spacing:.12em; text-transform:uppercase; }
    .school-status { display:inline-flex; align-items:center; gap:.4rem; padding:.4rem .65rem; border-radius:999px; background:#e9f6ed; color:#2c804a; font-size:.65rem; font-weight:750; }
    .school-status i { width:.4rem; height:.4rem; border-radius:50%; background:#3da665; }
    .metric-grid { display:grid; grid-template-columns:repeat(4,minmax(0,1fr)); gap:.8rem; margin-bottom:1.3rem; }
    .metric-grid article { min-height:5.5rem; display:flex; align-items:center; gap:.8rem; padding:1rem; border:1px solid #e7ede8; border-radius:.8rem; background:#fff; box-shadow:0 5px 18px #15342308; }
    .metric-grid article>div { min-width:0; display:grid; gap:.3rem; }
    .metric-grid small { color:#7f8c83; font-size:.69rem; }
    .metric-grid strong { color:#1e3829; font-size:1.2rem; font-weight:800; letter-spacing:-.025em; overflow-wrap:anywhere; }
    .metric-icon,.module-icon { flex:0 0 2.4rem; width:2.4rem; height:2.4rem; display:grid; place-items:center; border-radius:.72rem; font-size:1.05rem; font-weight:750; }
    .blue { background:#eaf1ff; color:#3474d8; } .violet { background:#f0edff; color:#7551cc; } .green { background:#e7f5eb; color:#21975c; } .amber { background:#fff3e4; color:#da851c; }
    .compact-metrics { grid-template-columns:repeat(3,minmax(0,1fr)); }
    .module-section { margin:0 0 1.5rem; }
    .section-heading { margin:0 0 .75rem; }
    .section-heading>span { color:#718078; font-size:.68rem; }
    .module-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:.7rem; }
    .module-card { min-width:0; min-height:4.9rem; display:flex; align-items:center; gap:.7rem; padding:.75rem; border:1px solid #e7ede8; border-radius:.8rem; background:#fff; box-shadow:0 5px 18px #15342306; color:inherit; text-decoration:none; transition:transform .15s,border-color .15s,box-shadow .15s; }
    .module-card:hover { transform:translateY(-2px); border-color:#b8d7bf; box-shadow:0 9px 22px #15342312; }
    .module-card>span:nth-child(2) { min-width:0; flex:1; display:grid; gap:.25rem; }
    .module-card strong { overflow:hidden; color:#284534; text-overflow:ellipsis; white-space:nowrap; font-size:.76rem; }
    .module-card small { overflow:hidden; color:#87958c; text-overflow:ellipsis; white-space:nowrap; font-size:.63rem; }
    .module-card>b { color:#8aa392; font-size:1rem; }
    .settings-card { max-width:none; margin:0 0 1.2rem; padding:clamp(1.2rem,3vw,2rem); border:1px solid #e4ebe5; border-radius:.95rem; background:#fff; box-shadow:0 6px 22px #15342308; }
    .members-card { margin-bottom:1.2rem; }
    .family-access-card { margin-bottom:1.2rem; }
    .family-link-form { display:grid; grid-template-columns:1fr 1fr auto; align-items:end; gap:1rem; max-width:none; }
    .portal-guardian-list { display:grid; gap:.7rem; margin-top:1.2rem; }
    .portal-guardian-list article { display:grid; grid-template-columns:1fr auto; align-items:center; gap:1rem; padding:1rem; border:1px solid rgba(100,116,139,.16); border-radius:.8rem; }
    .portal-guardian-list article>div:first-child { display:grid; gap:.2rem; }
    .portal-guardian-list small,.portal-links { color:var(--ss-muted); font-size:.82rem; }
    .portal-links { display:grid; justify-items:end; gap:.4rem; }
    .portal-links span { display:flex; align-items:center; gap:.6rem; }
    .portal-links button { border:0; background:transparent; color:#b42318; text-decoration:underline; }
    .student-names { margin-top:.2rem; }
    .portal-leave-card { margin-bottom:1.5rem; }
    .portal-leave-list { display:grid; gap:.7rem; margin-top:1.2rem; }
    .portal-leave-list article { display:grid; gap:.75rem; padding:1rem; border:1px solid rgba(100,116,139,.16); border-radius:.8rem; }
    .leave-request-heading,.leave-actions { display:flex; justify-content:space-between; align-items:center; gap:.8rem; }
    .leave-request-heading>div { display:grid; gap:.25rem; }
    .leave-request-heading small { color:var(--ss-muted); font-size:.82rem; }
    .leave-reason { margin:0; white-space:pre-wrap; }
    .review-note-label { max-width:40rem; margin:0; }
    .empty-portal { color:var(--ss-muted); }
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
    @media (max-width:1100px) { .metric-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } .module-grid { grid-template-columns:repeat(2,minmax(0,1fr)); } }
    @media (max-width:850px) { .admin-layout { grid-template-columns:1fr; } .admin-sidebar { position:static; height:auto; overflow:visible; padding:.7rem .85rem; } .school-brand { min-height:2.6rem; padding:0 .2rem .65rem; } .school-brand img,.brand-mark { width:2rem; height:2rem; flex-basis:2rem; } .nav-heading { display:none; } .admin-sidebar nav { display:flex; gap:.25rem; overflow-x:auto; padding:.25rem 0; } .admin-sidebar nav a { min-height:2.2rem; flex:0 0 auto; white-space:nowrap; } .sidebar-signout { position:absolute; top:.78rem; right:.8rem; min-height:2rem; margin:0; padding:.25rem .45rem; border:1px solid #315a45; border-radius:.5rem; } .admin-header { min-height:4rem; } }
    @media (max-width:720px) { .family-link-form { grid-template-columns:1fr; gap:0; } .portal-guardian-list article { grid-template-columns:1fr; } .portal-links { justify-items:start; } .leave-request-heading { align-items:flex-start; flex-direction:column; } }
    @media (max-width:560px) { .workspace-content { padding:1rem .8rem; } .metric-grid,.compact-metrics { grid-template-columns:repeat(2,minmax(0,1fr)); gap:.55rem; } .metric-grid article { min-height:4.8rem; gap:.55rem; padding:.7rem; } .metric-icon { width:2rem; height:2rem; flex-basis:2rem; font-size:.9rem; } .metric-grid strong { font-size:1rem; } .module-grid { grid-template-columns:1fr; gap:.5rem; } .overview-heading h2 { font-size:1.18rem; } .overview-heading { align-items:flex-start; } .color-grid { grid-template-columns:1fr; gap:0; } .settings-row { grid-template-columns:1fr; gap:0; } }
  `],
})
export class SchoolDashboardPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly branding = inject(TenantBrandingService);
  school: SchoolDashboardData['school'] | null = null;
  snapshot: SchoolDashboardSnapshot | null = null;
  role = '';
  enabledModules: string[] = [];
  canManageMembers = false;
  members: SchoolMemberRow[] = [];
  canManagePortal = false;
  canManageCommunications = false;
  canManageTransport = false;
  canManageLibrary = false;
  canManageInventory = false;
  canViewAnalytics = false;
  portalGuardians: PortalGuardian[] = [];
  portalLeaveRequests: PortalLeaveRequest[] = [];
  portalLinkForm = { guardianId: '', parentUserId: '' };
  portalLinkSaving = false;
  portalReviewNotes: Record<string, string> = {};
  reviewingLeaveId: string | null = null;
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
      this.canManagePortal = dashboard.permissions.includes('school:portal:manage') && dashboard.enabledModules.includes('portal');
      this.canManageCommunications = dashboard.permissions.includes('school:communications:manage') && dashboard.enabledModules.includes('communications');
      this.canManageTransport = dashboard.permissions.includes('school:transport:manage') && dashboard.enabledModules.includes('transport');
      this.canManageLibrary = dashboard.permissions.includes('school:library:manage') && dashboard.enabledModules.includes('library');
      this.canManageInventory = dashboard.permissions.includes('school:inventory:manage') && dashboard.enabledModules.includes('inventory');
      this.canViewAnalytics = dashboard.permissions.includes('school:analytics:read') && dashboard.enabledModules.includes('analytics');
      if (this.canViewAnalytics) await this.loadSnapshot();
      if (this.canManagePortal) await Promise.all([this.loadPortalGuardians(), this.loadPortalLeaveRequests()]);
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

  private async loadSnapshot(): Promise<void> {
    const today = new Date();
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const toDate = (date: Date): string =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    try {
      this.snapshot = await firstValueFrom(this.http.get<SchoolDashboardSnapshot>('/api/v1/school/analytics', {
        params: {
          from: toDate(monthStart),
          to: toDate(today),
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
        },
      }));
    } catch {
      this.snapshot = null;
    }
  }

  formatNumber(value: number): string {
    return new Intl.NumberFormat('en-IN').format(value);
  }

  formatCurrency(value: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(value);
  }

  async loadPortalGuardians(): Promise<void> {
    const response = await firstValueFrom(this.http.get<{ items: PortalGuardian[] }>('/api/v1/school/portal/admin/guardians'));
    this.portalGuardians = response.items;
  }

  async loadPortalLeaveRequests(): Promise<void> {
    const response = await firstValueFrom(this.http.get<{ items: PortalLeaveRequest[] }>('/api/v1/school/portal/admin/leave-requests'));
    this.portalLeaveRequests = response.items;
  }

  matchingParentAccounts(): SchoolMemberRow[] {
    const email = this.portalGuardians.find(({ id }) => id === this.portalLinkForm.guardianId)?.email?.trim().toLowerCase();
    if (!email) return [];
    return this.members.filter(({ status, role, user }) => status === 'ACTIVE' && role.code === 'PARENT' && user.isActive !== false && user.email.trim().toLowerCase() === email);
  }

  parentAccountName(platformUserId: string): string {
    const member = this.members.find(({ user }) => user.id === platformUserId);
    return member ? `${member.user.firstName} ${member.user.lastName} (${member.user.email})` : 'Parent account';
  }

  async linkGuardian(): Promise<void> {
    if (!this.portalLinkForm.guardianId || !this.portalLinkForm.parentUserId) return;
    this.portalLinkSaving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/portal/admin/guardian-links', this.portalLinkForm));
      this.portalLinkForm = { guardianId: '', parentUserId: '' };
      await this.loadPortalGuardians();
    } catch (error: unknown) {
      this.error = this.memberApiMessage(error) ?? 'Parent access could not be granted.';
    } finally {
      this.portalLinkSaving = false;
    }
  }

  async unlinkGuardian(linkId: string): Promise<void> {
    this.portalLinkSaving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.delete(`/api/v1/school/portal/admin/guardian-links/${linkId}`));
      await this.loadPortalGuardians();
    } catch (error: unknown) {
      this.error = this.memberApiMessage(error) ?? 'Parent access could not be removed.';
    } finally {
      this.portalLinkSaving = false;
    }
  }

  async reviewLeaveRequest(request: PortalLeaveRequest, status: 'APPROVED' | 'REJECTED'): Promise<void> {
    this.reviewingLeaveId = request.id;
    this.error = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/portal/admin/leave-requests/${request.id}/review`, {
        status,
        note: this.portalReviewNotes[request.id]?.trim() || undefined,
      }));
      await this.loadPortalLeaveRequests();
    } catch (error: unknown) {
      this.error = this.memberApiMessage(error) ?? 'The leave request could not be reviewed.';
    } finally {
      this.reviewingLeaveId = null;
    }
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

import { HttpClient } from '@angular/common/http';
import { DatePipe } from '@angular/common';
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
  imports: [DatePipe, FormsModule, RouterLink],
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
          @if (canManageLibrary) { <a class="summary-card students-link" routerLink="/school/library"><span>Library</span><strong>Manage catalog and loans</strong></a> }
          @if (canManageInventory) { <a class="summary-card students-link" routerLink="/school/inventory"><span>Inventory</span><strong>Track stock and movements</strong></a> }
          @if (canManageTransport) { <a class="summary-card students-link" routerLink="/school/transport"><span>Student transport</span><strong>Manage routes and allocations</strong></a> }
          <article class="summary-card"><span>Account status</span><strong>{{ school.status }}</strong></article>
          <article class="summary-card"><span>Your role</span><strong>{{ role }}</strong></article>
          <article class="summary-card"><span>Enabled modules</span><strong>{{ enabledModules.length }}</strong></article>
          <a class="summary-card students-link" routerLink="/school/students"><span>Student management</span><strong>Open directory →</strong></a>
          <a class="summary-card students-link" routerLink="/school/staff"><span>Teacher &amp; staff management</span><strong>Open team directory →</strong></a>
          <a class="summary-card students-link" routerLink="/school/attendance"><span>Attendance</span><strong>Open register →</strong></a>
          <a class="summary-card students-link" routerLink="/school/examinations"><span>Examinations</span><strong>Open exam workspace →</strong></a>
          <a class="summary-card students-link" routerLink="/school/learning"><span>Homework &amp; learning</span><strong>Manage classwork →</strong></a>
          <a class="summary-card students-link" routerLink="/school/fees"><span>Fee management</span><strong>Manage invoices →</strong></a>
          @if (canManageCommunications) { <a class="summary-card students-link" routerLink="/school/communications"><span>Communications</span><strong>Open family inbox →</strong></a> }
          @if (canViewAnalytics) { <a class="summary-card students-link" routerLink="/school/analytics"><span>Analytics &amp; reports</span><strong>Review school performance →</strong></a> }
          <a class="summary-card students-link" routerLink="/school/billing"><span>Subscription &amp; pricing</span><strong>View plan details →</strong></a>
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
            <label>Initial password <span class="field-hint">Required for a new account; existing accounts keep their current password.</span><input class="form-control" type="password" name="memberPassword" minlength="12" maxlength="128" [(ngModel)]="memberForm.initialPassword" autocomplete="new-password" /></label>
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
    .family-access-card { margin-bottom:1.5rem; }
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
    @media (max-width:720px) { .family-link-form { grid-template-columns:1fr; gap:0; } .portal-guardian-list article { grid-template-columns:1fr; } .portal-links { justify-items:start; } .leave-request-heading { align-items:flex-start; flex-direction:column; } }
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

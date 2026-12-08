import { DatePipe, TitleCasePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

interface SubjectRecord { id: string; code: string; name: string }
interface AcademicYear { id: string; name: string; isCurrent: boolean }
interface SchoolClass { id: string; name: string; sections: { id: string; name: string }[] }
interface StaffAssignment {
  id: string;
  subject: SubjectRecord;
  academicYear: { id: string; name: string };
  section: { id: string; name: string; schoolClass: { id: string; name: string } };
}
interface StaffMember {
  id: string;
  employeeNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  email: string | null;
  phone: string;
  type: 'TEACHING' | 'NON_TEACHING';
  designation: string;
  department: string | null;
  dateOfJoining: string;
  status: 'ACTIVE' | 'ON_LEAVE' | 'INACTIVE' | 'RESIGNED';
  assignments: StaffAssignment[];
}
interface StaffPageData { items: StaffMember[]; page: number; pageSize: number; total: number; totalPages: number }
interface StaffSummary { activeTeachers: number; activeOtherStaff: number; subjects: number; assignments: number }
interface Dashboard { school: { name: string } }

@Component({
  selector: 'app-staff-page',
  imports: [DatePipe, FormsModule, RouterLink, TitleCasePipe],
  template: `
    <div class="staff-workspace">
      <aside class="staff-sidebar">
        <a class="brand" routerLink="/school/dashboard"><span class="brand-mark">S</span><span><b>Smart School</b><small>ADMIN PORTAL</small></span></a>
        <div class="school-card"><span class="school-mark">{{ schoolName.charAt(0) || 'S' }}</span><span><b>{{ schoolName }}</b><small>School workspace</small></span></div>
        <p class="nav-heading">WORKSPACE</p>
        <nav aria-label="School navigation">
          <a routerLink="/school/dashboard">⌂ <span>Overview</span></a>
          <a routerLink="/school/students">♙ <span>Students</span></a>
          <a class="selected" routerLink="/school/staff">♧ <span>Teachers &amp; staff</span><b>{{ summary.activeTeachers }}</b></a>
          <a routerLink="/school/attendance">◷ <span>Attendance</span></a>
          <a routerLink="/school/fees">▤ <span>Fees</span></a>
          <a routerLink="/school/examinations">▧ <span>Examinations</span></a>
          <a routerLink="/school/learning">✎ <span>Homework &amp; learning</span></a>
        </nav>
        <div class="sidebar-bottom"><div class="setup-hint"><span>✦</span><b>Keep your team organized</b><small>Add teachers and staff, then map teaching subjects to class sections.</small></div><button class="signout" type="button" (click)="logout()"><span class="user-mark">{{ userInitials }}</span><span><b>School administrator</b><small>Sign out of workspace</small></span><i>⋯</i></button></div>
      </aside>

      <main class="staff-main">
        <header class="topbar"><div class="crumb">School workspace <span>/</span> <b>Teachers &amp; staff</b></div><div class="top-actions"><span class="year-tag">{{ currentYearName || 'Academic year not set' }}</span><span class="user-mark">{{ userInitials }}</span></div></header>
        <section class="content">
          @if (error) { <div class="error-banner" role="alert">{{ error }}<button type="button" aria-label="Dismiss" (click)="error = ''">×</button></div> }
          <div class="heading"><div><p class="eyebrow">PEOPLE &amp; RECORDS</p><h1>Teachers &amp; staff</h1><p>Manage your team, subject catalog, and teaching allocations.</p></div><div class="actions"><button class="button secondary" type="button" (click)="subjectModalOpen = true">＋ Subjects</button><button class="button primary" type="button" (click)="openStaffForm()">＋ Add staff member</button></div></div>

          <section class="summary-grid" aria-label="Staff overview"><article><span>Active teachers</span><b>{{ summary.activeTeachers }}</b><small>Teaching staff</small></article><article><span>Other staff</span><b>{{ summary.activeOtherStaff }}</b><small>Non-teaching team</small></article><article><span>Subjects</span><b>{{ summary.subjects }}</b><small>In the school catalog</small></article><article><span>Subject allocations</span><b>{{ summary.assignments }}</b><small>Teacher to class links</small></article></section>

          <section class="directory">
            <header class="directory-head"><div><h2>Staff directory</h2><p>Search profiles and open a record to manage teaching assignments.</p></div><span>{{ pageData.total }} members</span></header>
            <div class="filters"><label class="search"><span>⌕</span><input name="q" type="search" placeholder="Search name, email, or employee ID" [(ngModel)]="search" (ngModelChange)="onSearchChanged()" /></label><select name="typeFilter" aria-label="Filter by staff type" [(ngModel)]="typeFilter" (ngModelChange)="applyFilters()"><option value="">All team members</option><option value="TEACHING">Teachers</option><option value="NON_TEACHING">Non-teaching staff</option></select><select name="statusFilter" aria-label="Filter by status" [(ngModel)]="statusFilter" (ngModelChange)="applyFilters()"><option value="">All statuses</option><option value="ACTIVE">Active</option><option value="ON_LEAVE">On leave</option><option value="INACTIVE">Inactive</option><option value="RESIGNED">Resigned</option></select><button type="button" class="refresh" title="Refresh directory" (click)="refresh()">↻</button></div>
            <div class="table-scroll"><table><thead><tr><th>STAFF MEMBER</th><th>EMPLOYEE ID</th><th>DESIGNATION</th><th>TEAM</th><th>SUBJECTS</th><th>STATUS</th><th></th></tr></thead><tbody>
              @if (loading) { <tr><td colspan="7"><div class="empty"><span class="spinner"></span><b>Loading team directory</b><small>Getting the latest school records.</small></div></td></tr> }
              @else if (!pageData.items.length) { <tr><td colspan="7"><div class="empty"><span class="empty-icon">♧</span><b>{{ search || typeFilter || statusFilter ? 'No matching staff records' : 'Start building your school team' }}</b><small>{{ search || typeFilter || statusFilter ? 'Change the search or filters and try again.' : 'Add a staff profile, then create subjects and assign teachers.' }}</small>@if (!search && !typeFilter && !statusFilter) { <button class="button primary" type="button" (click)="openStaffForm()">Add your first staff member</button> }</div></td></tr> }
              @else { @for (member of pageData.items; track member.id) { <tr tabindex="0" (click)="openProfile(member)" (keydown.enter)="openProfile(member)"><td><div class="person"><span class="initials" [class]="'initials tone-' + (member.firstName.charCodeAt(0) % 5)">{{ initials(member) }}</span><span><b>{{ member.firstName }} {{ member.middleName ? member.middleName + ' ' : '' }}{{ member.lastName }}</b><small>{{ member.email || member.phone }}</small></span></div></td><td><code>{{ member.employeeNumber }}</code></td><td><b>{{ member.designation }}</b><small>{{ member.department || 'School team' }}</small></td><td><span class="type-chip" [class.non-teaching]="member.type === 'NON_TEACHING'">{{ member.type === 'TEACHING' ? 'Teaching' : 'Non-teaching' }}</span></td><td>{{ member.assignments.length }} subject{{ member.assignments.length === 1 ? '' : 's' }}</td><td><span class="status" [class.inactive]="member.status !== 'ACTIVE'"><i></i>{{ member.status | titlecase }}</span></td><td><button class="more" type="button" aria-label="View staff profile" (click)="$event.stopPropagation(); openProfile(member)">···</button></td></tr> } }
            </tbody></table></div>
            <footer class="table-footer"><span>Showing <b>{{ pageData.total ? (pageData.page - 1) * pageData.pageSize + 1 : 0 }}–{{ Math.min(pageData.page * pageData.pageSize, pageData.total) }}</b> of <b>{{ pageData.total }}</b></span><div><button type="button" [disabled]="pageData.page <= 1 || loading" (click)="changePage(-1)">← Previous</button><span>Page {{ pageData.page }} of {{ pageData.totalPages || 1 }}</span><button type="button" [disabled]="pageData.page >= pageData.totalPages || loading" (click)="changePage(1)">Next →</button></div></footer>
          </section>
          <p class="privacy"><span>▣</span> Staff records and subject allocations are stored in this school’s private database.</p>
        </section>
      </main>
    </div>

    @if (staffModalOpen) { <div class="backdrop" (click)="staffModalOpen = false" role="presentation"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="staff-modal-title" (click)="$event.stopPropagation()"><header class="modal-head"><div><p class="eyebrow">NEW PROFILE</p><h2 id="staff-modal-title">Add staff member</h2><p>Record the employee details for your school directory.</p></div><button class="close" type="button" aria-label="Close" (click)="staffModalOpen = false">×</button></header><form (ngSubmit)="createStaff()"><div class="form-grid"><label>Employee number<input class="control" name="employeeNumber" required maxlength="40" placeholder="e.g. EMP-0042" [(ngModel)]="newStaff.employeeNumber" /></label><label>Staff type<select class="control" name="staffType" required [(ngModel)]="newStaff.type"><option value="">Choose team</option><option value="TEACHING">Teaching</option><option value="NON_TEACHING">Non-teaching</option></select></label><label>First name<input class="control" name="firstName" required maxlength="80" [(ngModel)]="newStaff.firstName" /></label><label>Middle name <small>Optional</small><input class="control" name="middleName" maxlength="80" [(ngModel)]="newStaff.middleName" /></label><label>Last name<input class="control" name="lastName" required maxlength="80" [(ngModel)]="newStaff.lastName" /></label><label>Designation<input class="control" name="designation" required maxlength="120" placeholder="e.g. Mathematics Teacher" [(ngModel)]="newStaff.designation" /></label><label>Department <small>Optional</small><input class="control" name="department" maxlength="120" placeholder="e.g. Science" [(ngModel)]="newStaff.department" /></label><label>Date joined<input class="control" name="dateOfJoining" type="date" required [(ngModel)]="newStaff.dateOfJoining" /></label><label>Email <small>Optional</small><input class="control" name="email" type="email" [(ngModel)]="newStaff.email" /></label><label>Phone<input class="control" name="phone" type="tel" required placeholder="+91 98765 43210" [(ngModel)]="newStaff.phone" /></label></div>@if (error) { <p class="form-error" role="alert">{{ error }}</p> }<footer class="modal-actions"><button type="button" class="button secondary" (click)="staffModalOpen = false">Cancel</button><button type="submit" class="button primary" [disabled]="saving">{{ saving ? 'Saving…' : 'Save staff profile' }}</button></footer></form></section></div> }

    @if (subjectModalOpen) { <div class="backdrop" (click)="subjectModalOpen = false" role="presentation"><section class="modal narrow" role="dialog" aria-modal="true" aria-labelledby="subject-modal-title" (click)="$event.stopPropagation()"><header class="modal-head"><div><p class="eyebrow">CURRICULUM</p><h2 id="subject-modal-title">Subject catalog</h2><p>Add the subjects teachers can be assigned to sections.</p></div><button class="close" type="button" aria-label="Close" (click)="subjectModalOpen = false">×</button></header><form (ngSubmit)="createSubject()"><div class="form-grid"><label>Subject code<input class="control" name="subjectCode" required maxlength="24" placeholder="MATH" [(ngModel)]="newSubject.code" /></label><label>Subject name<input class="control" name="subjectName" required maxlength="100" placeholder="Mathematics" [(ngModel)]="newSubject.name" /></label></div>@if (error) { <p class="form-error" role="alert">{{ error }}</p> }<footer class="modal-actions"><button type="button" class="button secondary" (click)="subjectModalOpen = false">Close</button><button type="submit" class="button primary" [disabled]="saving">Add subject</button></footer></form><div class="subject-list"><b>Current subjects</b>@for (subject of subjects; track subject.id) { <span><code>{{ subject.code }}</code>{{ subject.name }}</span> } @empty { <small>No subjects in the catalog yet.</small> }</div></section></div> }

    @if (selectedMember) { <div class="backdrop" (click)="selectedMember = null" role="presentation"><section class="modal profile-modal" role="dialog" aria-modal="true" aria-labelledby="staff-profile-title" (click)="$event.stopPropagation()"><header class="modal-head"><div><p class="eyebrow">STAFF PROFILE · {{ selectedMember.employeeNumber }}</p><h2 id="staff-profile-title">{{ selectedMember.firstName }} {{ selectedMember.lastName }}</h2><p>{{ selectedMember.designation }} · {{ selectedMember.type === 'TEACHING' ? 'Teaching' : 'Non-teaching' }}</p></div><button class="close" type="button" aria-label="Close" (click)="selectedMember = null">×</button></header>@if (profileLoading) { <p>Loading staff profile…</p> } @else { <div class="profile-grid"><div><span>Contact</span><b>{{ selectedMember.email || 'No email provided' }}</b><small>{{ selectedMember.phone }}</small></div><div><span>Employment</span><b>{{ selectedMember.department || 'School team' }}</b><small>Joined {{ selectedMember.dateOfJoining | date:'d MMM yyyy' }} · {{ selectedMember.status | titlecase }}</small></div></div><div class="allocation-head"><div><h3>Subject allocations</h3><p>Assignments by class section and academic year.</p></div></div><div class="allocation-list">@for (assignment of selectedMember.assignments; track assignment.id) { <article><span class="subject-code">{{ assignment.subject.code }}</span><div><b>{{ assignment.subject.name }}</b><small>{{ assignment.section.schoolClass.name }} · {{ assignment.section.name }} · {{ assignment.academicYear.name }}</small></div></article> } @empty { <p>No subject allocations yet.</p> }</div>
        @if (selectedMember.type === 'TEACHING' && selectedMember.status === 'ACTIVE') { <form class="assign-form" (ngSubmit)="assignSubject()"><h3>Assign a subject</h3><div class="form-grid"><label>Subject<select class="control" name="assignmentSubject" required [(ngModel)]="newAssignment.subjectId"><option value="">Select subject</option>@for (subject of subjects; track subject.id) { <option [value]="subject.id">{{ subject.code }} · {{ subject.name }}</option> }</select></label><label>Academic year<select class="control" name="assignmentYear" required [(ngModel)]="newAssignment.academicYearId"><option value="">Select year</option>@for (year of years; track year.id) { <option [value]="year.id">{{ year.name }}</option> }</select></label><label>Class &amp; section<select class="control" name="assignmentSection" required [(ngModel)]="newAssignment.sectionId"><option value="">Select section</option>@for (schoolClass of classes; track schoolClass.id) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label></div>@if (error) { <p class="form-error" role="alert">{{ error }}</p> }<button type="submit" class="button primary" [disabled]="saving || !subjects.length || !years.length">{{ saving ? 'Saving…' : 'Add allocation' }}</button></form> }
      }<footer class="modal-actions"><button type="button" class="button secondary" (click)="selectedMember = null">Close profile</button></footer></section></div> }
  `,

})
export class StaffPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly Math = Math;
  schoolName = 'School workspace';
  userInitials = 'SA';
  summary: StaffSummary = { activeTeachers: 0, activeOtherStaff: 0, subjects: 0, assignments: 0 };
  subjects: SubjectRecord[] = [];
  years: AcademicYear[] = [];
  classes: SchoolClass[] = [];
  pageData: StaffPageData = { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 };
  currentYearName = '';
  loading = true;
  saving = false;
  profileLoading = false;
  error = '';
  search = '';
  typeFilter = '';
  statusFilter = '';
  page = 1;
  staffModalOpen = false;
  subjectModalOpen = false;
  selectedMember: StaffMember | null = null;
  private searchTimer?: ReturnType<typeof setTimeout>;
  newStaff = this.emptyStaff();
  newSubject = { code: '', name: '' };
  newAssignment = { subjectId: '', academicYearId: '', sectionId: '' };

  async ngOnInit(): Promise<void> { await this.loadWorkspace(); }

  async loadWorkspace(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [dashboard, summary, subjects, years, classes] = await Promise.all([
        firstValueFrom(this.http.get<Dashboard>('/api/v1/school/dashboard')),
        firstValueFrom(this.http.get<StaffSummary>('/api/v1/school/staff/summary')),
        firstValueFrom(this.http.get<SubjectRecord[]>('/api/v1/school/subjects')),
        firstValueFrom(this.http.get<AcademicYear[]>('/api/v1/school/academic-years')),
        firstValueFrom(this.http.get<SchoolClass[]>('/api/v1/school/classes')),
      ]);
      this.schoolName = dashboard.school.name;
      this.summary = summary;
      this.subjects = subjects;
      this.years = years;
      this.classes = classes;
      this.currentYearName = years.find((year) => year.isCurrent)?.name ?? '';
      await this.loadStaff();
    } catch {
      this.error = 'The staff workspace could not be loaded. Check your school access and try again.';
      this.loading = false;
    }
  }

  async loadStaff(): Promise<void> {
    this.loading = true;
    this.error = '';
    let params = new HttpParams().set('page', this.page).set('pageSize', 10);
    if (this.search.trim()) params = params.set('q', this.search.trim());
    if (this.typeFilter) params = params.set('type', this.typeFilter);
    if (this.statusFilter) params = params.set('status', this.statusFilter);
    try {
      this.pageData = await firstValueFrom(this.http.get<StaffPageData>('/api/v1/school/staff', { params }));
    } catch {
      this.error = 'Staff records could not be loaded. Please try again.';
    } finally { this.loading = false; }
  }

  onSearchChanged(): void {
    this.page = 1;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.loadStaff(), 250);
  }

  applyFilters(): void { this.page = 1; void this.loadStaff(); }
  changePage(delta: number): void { this.page = Math.max(1, this.pageData.page + delta); void this.loadStaff(); }
  initials(member: StaffMember): string { return `${member.firstName.charAt(0)}${member.lastName.charAt(0)}`.toUpperCase(); }
  async refresh(): Promise<void> { await this.loadWorkspace(); }

  openStaffForm(): void {
    this.error = '';
    this.newStaff = this.emptyStaff();
    this.staffModalOpen = true;
  }

  async createStaff(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/staff', {
        ...this.newStaff,
        middleName: this.newStaff.middleName || undefined,
        email: this.newStaff.email || undefined,
        department: this.newStaff.department || undefined,
      }));
      this.staffModalOpen = false;
      this.page = 1;
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Staff profile could not be saved. Check the employee number and contact details.');
    } finally { this.saving = false; }
  }

  async createSubject(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/subjects', this.newSubject));
      this.newSubject = { code: '', name: '' };
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Subject could not be added. The code and name must be unique.');
    } finally { this.saving = false; }
  }

  async openProfile(member: StaffMember): Promise<void> {
    this.error = '';
    this.selectedMember = member;
    this.profileLoading = true;
    this.newAssignment = { subjectId: '', academicYearId: this.years.find((year) => year.isCurrent)?.id ?? '', sectionId: '' };
    try {
      this.selectedMember = await firstValueFrom(this.http.get<StaffMember>(`/api/v1/school/staff/${member.id}`));
    } catch {
      this.error = 'The staff profile could not be loaded.';
    } finally { this.profileLoading = false; }
  }

  async assignSubject(): Promise<void> {
    if (!this.selectedMember) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/staff/${this.selectedMember.id}/subjects`, this.newAssignment));
      const memberId = this.selectedMember.id;
      await this.loadWorkspace();
      const directoryMember = this.pageData.items.find((member) => member.id === memberId);
      if (directoryMember) await this.openProfile(directoryMember);
      else this.selectedMember = await firstValueFrom(this.http.get<StaffMember>(`/api/v1/school/staff/${memberId}`));
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Subject allocation could not be saved. Check the selected subject, year, and section.');
    } finally { this.saving = false; }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }

  private emptyStaff() {
    return { employeeNumber: '', firstName: '', middleName: '', lastName: '', email: '', phone: '', type: '', designation: '', department: '', dateOfJoining: '' };
  }

  private apiMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const response = error.error;
      if (typeof response === 'object' && response !== null && 'message' in response && typeof response.message === 'string') return response.message;
    }
    return fallback;
  }
}

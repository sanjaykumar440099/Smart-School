import { DatePipe, TitleCasePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

interface AcademicYear { id: string; name: string; startDate: string; endDate: string; isCurrent: boolean }
interface SchoolClass { id: string; name: string; sortOrder: number; sections: Section[] }
interface Section { id: string; name: string; schoolClassId?: string }
interface Enrollment {
  id: string;
  status: string;
  academicYear: { id: string; name: string; isCurrent?: boolean };
  section: { id: string; name: string; schoolClass: { id: string; name: string } };
}
interface GuardianLink { relationship: string; isPrimary?: boolean; guardian: { id?: string; firstName: string; lastName: string; phone: string; email: string | null } }
interface Student {
  id: string;
  admissionNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  status: string;
  admittedAt: string;
  primaryGuardian?: GuardianLink | null;
  guardians?: GuardianLink[];
  enrollments: Enrollment[];
}
interface StudentPage { items: Student[]; page: number; pageSize: number; total: number; totalPages: number }
interface Dashboard { school: { name: string } }
interface Summary { activeStudents: number; classes: number; currentAcademicYear: { id: string; name: string } | null }

@Component({
  selector: 'app-students-page',
  imports: [DatePipe, FormsModule, RouterLink, TitleCasePipe],
  template: `
    <div class="workspace">
      <aside class="sidebar">
        <a class="brand" routerLink="/school/dashboard" aria-label="Smart School dashboard">
          <span class="brand-mark">S</span><span><strong>Smart School</strong><small>ADMIN PORTAL</small></span>
        </a>
        <div class="school-switch"><span class="school-avatar">{{ schoolName.charAt(0) || 'S' }}</span><span><strong>{{ schoolName }}</strong><small>School workspace</small></span><span class="chevron">⌄</span></div>
        <p class="nav-caption">WORKSPACE</p>
        <nav aria-label="School navigation">
          <a class="nav-link" routerLink="/school/dashboard"><span class="nav-icon">⌂</span>Overview</a>
          <a class="nav-link active" routerLink="/school/students"><span class="nav-icon">♙</span>Students<span class="nav-count">{{ summary.activeStudents }}</span></a>
          <a class="nav-link" routerLink="/school/staff"><span class="nav-icon">♧</span>Teachers &amp; staff</a>
          <a class="nav-link" routerLink="/school/attendance"><span class="nav-icon">◷</span>Attendance</a>
          <a class="nav-link" routerLink="/school/fees"><span class="nav-icon">▤</span>Fees</a>
          <a class="nav-link" routerLink="/school/examinations"><span class="nav-icon">▧</span>Examinations</a>
          <a class="nav-link" routerLink="/school/learning"><span class="nav-icon">✎</span>Homework &amp; learning</a>
        </nav>
        <div class="sidebar-bottom">
          <div class="help-card"><span class="help-icon">✦</span><strong>Set up your directory</strong><small>Add an academic year and classes before enrolling students.</small><button type="button" (click)="setupOpen = true">Open academic setup <span>↗</span></button></div>
          <button class="profile-button" type="button" (click)="logout()"><span class="profile-avatar">{{ userInitials }}</span><span><strong>School administrator</strong><small>Sign out of workspace</small></span><span class="more">⋯</span></button>
        </div>
      </aside>

      <main class="main-area">
        <header class="topbar"><div class="breadcrumbs">School workspace <span>/</span> <strong>Students</strong></div><div class="top-actions"><span class="year-pill"><span class="live-dot"></span>{{ summary.currentAcademicYear?.name || 'Set academic year' }}</span><button class="avatar-button" type="button" title="School administrator">{{ userInitials }}</button></div></header>
        <section class="content">
          @if (error) { <div class="alert-banner" role="alert"><span>!</span>{{ error }}<button type="button" aria-label="Dismiss" (click)="error = ''">×</button></div> }
          <div class="page-heading"><div><p class="eyebrow">PEOPLE &amp; RECORDS</p><h1>Students</h1><p class="subtitle">Manage student records, guardians, and class enrollments.</p></div><div class="heading-actions"><button class="button secondary-button" type="button" (click)="setupOpen = true"><span>⚙</span> Academic setup</button><button class="button primary-button" type="button" (click)="openStudentForm()"><span class="plus">＋</span> Add student</button></div></div>

          <section class="stat-grid" aria-label="Student summary">
            <article class="stat-card"><div class="stat-top"><span>Active students</span><span class="stat-icon green">♙</span></div><strong>{{ summary.activeStudents }}</strong><small>Currently enrolled</small></article>
            <article class="stat-card"><div class="stat-top"><span>Class groups</span><span class="stat-icon blue">▦</span></div><strong>{{ summary.classes }}</strong><small>Across all grades</small></article>
            <article class="stat-card"><div class="stat-top"><span>Academic year</span><span class="stat-icon amber">▣</span></div><strong class="year-stat">{{ summary.currentAcademicYear?.name || 'Not set' }}</strong><small>{{ summary.currentAcademicYear ? 'Current enrollment period' : 'Add a year to begin' }}</small></article>
            <article class="stat-card tip-card"><span class="tip-icon">✦</span><div><strong>Keep records up to date</strong><small>Add guardians and enroll students in the right section for easy communication.</small></div></article>
          </section>

          <section class="directory-card">
            <div class="directory-heading"><div><h2>Student directory</h2><p>Browse and manage your school’s student records.</p></div><span class="record-count">{{ result.total }} records</span></div>
            <div class="filters"><label class="search-box"><span>⌕</span><input type="search" name="search" placeholder="Search by name or admission no..." [(ngModel)]="search" (ngModelChange)="onSearchChanged()" /></label><label class="filter-select"><span class="sr-only">Academic year</span><select name="yearFilter" [(ngModel)]="yearFilter" (ngModelChange)="applyFilters()"><option value="">All academic years</option>@for (year of years; track year.id) { <option [value]="year.id">{{ year.name }}</option> }</select></label><label class="filter-select"><span class="sr-only">Class section</span><select name="sectionFilter" [(ngModel)]="sectionFilter" (ngModelChange)="applyFilters()"><option value="">All classes</option>@for (schoolClass of classes; track schoolClass.id) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label><button class="icon-button" type="button" title="Refresh students" (click)="refresh()">↻</button></div>
            <div class="table-wrap">
              <table>
                <thead><tr><th>STUDENT</th><th>ADMISSION NO.</th><th>CLASS &amp; SECTION</th><th>GUARDIAN</th><th>STATUS</th><th><span class="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  @if (loading) { <tr><td colspan="6"><div class="empty-state"><span class="loader"></span><strong>Loading student records</strong><small>Getting the latest directory for this school.</small></div></td></tr> }
                  @else if (!result.items.length) { <tr><td colspan="6"><div class="empty-state"><span class="empty-illustration">♙</span><strong>{{ search || yearFilter || sectionFilter ? 'No matching students' : 'Your student directory is ready' }}</strong><small>{{ search || yearFilter || sectionFilter ? 'Try changing the search or filters.' : 'Add an academic year, class, and first student to get started.' }}</small>@if (!search && !yearFilter && !sectionFilter) { <button class="button primary-button" type="button" (click)="openStudentForm()">Add your first student</button> }</div></td></tr> }
                  @else { @for (student of result.items; track student.id) {
                    <tr (click)="showStudent(student)" tabindex="0" (keydown.enter)="showStudent(student)">
                      <td><div class="student-cell"><span class="student-avatar" [class]="'student-avatar tint-' + (student.firstName.charCodeAt(0) % 5)">{{ initials(student) }}</span><span><strong>{{ student.firstName }} {{ student.middleName ? student.middleName + ' ' : '' }}{{ student.lastName }}</strong><small>{{ student.gender | titlecase }} · Born {{ student.dateOfBirth | date:'d MMM yyyy' }}</small></span></div></td>
                      <td><span class="admission-code">{{ student.admissionNumber }}</span></td>
                      <td>@if (student.enrollments[0]; as enrollment) { <strong>{{ enrollment.section.schoolClass.name }}</strong><small class="sub-cell">Section {{ enrollment.section.name }} · {{ enrollment.academicYear.name }}</small> } @else { <span class="sub-cell">Not enrolled</span> }</td>
                      <td>@if (student.primaryGuardian; as guardianLink) { <strong>{{ guardianLink.guardian.firstName }} {{ guardianLink.guardian.lastName }}</strong><small class="sub-cell">{{ guardianLink.guardian.phone }}</small> } @else { <span class="sub-cell">No guardian linked</span> }</td>
                      <td><span class="status-badge" [class.inactive]="student.status !== 'ACTIVE'"><span></span>{{ student.status | titlecase }}</span></td>
                      <td><button class="row-more" type="button" aria-label="View student details" (click)="$event.stopPropagation(); showStudent(student)">···</button></td>
                    </tr>
                  } }
                </tbody>
              </table>
            </div>
            <footer class="table-footer"><span>Showing <strong>{{ result.total ? (result.page - 1) * result.pageSize + 1 : 0 }}–{{ Math.min(result.page * result.pageSize, result.total) }}</strong> of <strong>{{ result.total }}</strong> students</span><div class="pagination"><button type="button" [disabled]="result.page <= 1 || loading" (click)="changePage(-1)">← Previous</button><span>Page {{ result.page }} of {{ result.totalPages || 1 }}</span><button type="button" [disabled]="result.page >= result.totalPages || loading" (click)="changePage(1)">Next →</button></div></footer>
          </section>
          <p class="privacy-note"><span>▣</span> Student records are stored in this school’s private database.</p>
        </section>
      </main>
    </div>

    @if (studentFormOpen) {
      <div class="modal-backdrop" (click)="studentFormOpen = false" (keydown.escape)="studentFormOpen = false" role="presentation"><section class="modal-card student-modal" role="dialog" aria-modal="true" aria-labelledby="student-form-title" (click)="$event.stopPropagation()"><header class="modal-heading"><div><p class="eyebrow">NEW RECORD</p><h2 id="student-form-title">Add student</h2><p>Enter student, class, and guardian details.</p></div><button type="button" class="modal-close" aria-label="Close" (click)="studentFormOpen = false">×</button></header>
        <form (ngSubmit)="createStudent()"><div class="form-section-title">Student details</div><div class="form-grid"><label>Admission number<input class="form-control" name="admissionNumber" required maxlength="40" placeholder="e.g. 2026-0041" [(ngModel)]="newStudent.admissionNumber" /></label><label>Date of birth<input class="form-control" name="dateOfBirth" type="date" required [(ngModel)]="newStudent.dateOfBirth" /></label><label>First name<input class="form-control" name="firstName" required maxlength="80" [(ngModel)]="newStudent.firstName" /></label><label>Middle name <span class="optional">Optional</span><input class="form-control" name="middleName" maxlength="80" [(ngModel)]="newStudent.middleName" /></label><label>Last name<input class="form-control" name="lastName" required maxlength="80" [(ngModel)]="newStudent.lastName" /></label><label>Gender<select class="form-select" name="gender" required [(ngModel)]="newStudent.gender"><option value="">Select gender</option><option value="FEMALE">Female</option><option value="MALE">Male</option><option value="OTHER">Other</option><option value="PREFER_NOT_TO_SAY">Prefer not to say</option></select></label></div>
          <div class="form-section-title">Class placement</div><div class="form-grid"><label>Academic year<select class="form-select" name="academicYearId" required [(ngModel)]="newStudent.academicYearId"><option value="">Select year</option>@for (year of years; track year.id) { <option [value]="year.id">{{ year.name }}{{ year.isCurrent ? ' (Current)' : '' }}</option> }</select></label><label>Class &amp; section<select class="form-select" name="sectionId" required [(ngModel)]="newStudent.sectionId"><option value="">Select section</option>@for (schoolClass of classes; track schoolClass.id) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label></div>
          <div class="form-section-title">Primary guardian</div><div class="form-grid"><label>First name<input class="form-control" name="guardianFirstName" required maxlength="80" [(ngModel)]="newStudent.guardianFirstName" /></label><label>Last name<input class="form-control" name="guardianLastName" required maxlength="80" [(ngModel)]="newStudent.guardianLastName" /></label><label>Phone number<input class="form-control" name="guardianPhone" type="tel" required placeholder="+91 98765 43210" [(ngModel)]="newStudent.guardianPhone" /></label><label>Email <span class="optional">Optional</span><input class="form-control" name="guardianEmail" type="email" [(ngModel)]="newStudent.guardianEmail" /></label><label>Relationship<select class="form-select" name="guardianRelationship" required [(ngModel)]="newStudent.guardianRelationship"><option value="">Select relationship</option><option>Mother</option><option>Father</option><option>Guardian</option><option>Grandparent</option><option>Other</option></select></label></div>
          @if (error) { <p class="form-error" role="alert">{{ error }}</p> }<footer class="modal-actions"><button class="button secondary-button" type="button" (click)="studentFormOpen = false">Cancel</button><button class="button primary-button" type="submit" [disabled]="saving">{{ saving ? 'Saving…' : 'Save student' }}</button></footer>
        </form>
      </section></div>
    }

    @if (setupOpen) {
      <div class="modal-backdrop" (click)="setupOpen = false" role="presentation"><section class="modal-card setup-modal" role="dialog" aria-modal="true" aria-labelledby="setup-title" (click)="$event.stopPropagation()"><header class="modal-heading"><div><p class="eyebrow">GET ORGANIZED</p><h2 id="setup-title">Academic setup</h2><p>Set up the academic year, classes, and sections used for student enrollment.</p></div><button type="button" class="modal-close" aria-label="Close" (click)="setupOpen = false">×</button></header>
        <div class="setup-columns"><form class="setup-panel" (ngSubmit)="createYear()"><span class="setup-number">01</span><h3>Academic year</h3><label>Year name<input class="form-control" name="yearName" required placeholder="2026–2027" [(ngModel)]="newYear.name" /></label><div class="form-grid"><label>Starts<input class="form-control" name="yearStart" type="date" required [(ngModel)]="newYear.startDate" /></label><label>Ends<input class="form-control" name="yearEnd" type="date" required [(ngModel)]="newYear.endDate" /></label></div><label class="checkbox-label"><input type="checkbox" name="isCurrent" [(ngModel)]="newYear.isCurrent" /> Set as current academic year</label><button class="button primary-button" type="submit" [disabled]="saving">Add academic year</button><div class="existing-list">@for (year of years; track year.id) { <span>{{ year.name }} @if (year.isCurrent) { <b>Current</b> }</span> } @empty { <small>No academic year added yet.</small> }</div></form>
          <div class="setup-panel"><span class="setup-number">02</span><h3>Classes &amp; sections</h3><form (ngSubmit)="createClass()"><label>Class name<input class="form-control" name="className" required placeholder="e.g. Grade 1" [(ngModel)]="newClass.name" /></label><label>Display order<input class="form-control" name="classOrder" type="number" min="0" [(ngModel)]="newClass.sortOrder" /></label><button class="button secondary-button full-button" type="submit" [disabled]="saving">＋ Add class</button></form><form class="section-form" (ngSubmit)="createSection()"><label>Choose class<select class="form-select" name="sectionClassId" required [(ngModel)]="newSection.schoolClassId"><option value="">Select class</option>@for (schoolClass of classes; track schoolClass.id) { <option [value]="schoolClass.id">{{ schoolClass.name }}</option> }</select></label><label>Section name<input class="form-control" name="sectionName" required placeholder="A" [(ngModel)]="newSection.name" /></label><button class="button secondary-button full-button" type="submit" [disabled]="saving">＋ Add section</button></form><div class="existing-list">@for (schoolClass of classes; track schoolClass.id) { <span>{{ schoolClass.name }} <small>{{ schoolClass.sections.length }} sections</small></span> } @empty { <small>No classes added yet.</small> }</div></div></div>
        @if (error) { <p class="form-error" role="alert">{{ error }}</p> }<footer class="modal-actions"><button class="button primary-button" type="button" (click)="setupOpen = false">Done</button></footer>
      </section></div>
    }

    @if (selectedStudent) {
      <div class="modal-backdrop" (click)="selectedStudent = null" role="presentation"><section class="modal-card detail-modal" role="dialog" aria-modal="true" aria-labelledby="student-detail-title" (click)="$event.stopPropagation()"><header class="modal-heading"><div><p class="eyebrow">STUDENT PROFILE</p><h2 id="student-detail-title">{{ selectedStudent.firstName }} {{ selectedStudent.lastName }}</h2><p>{{ selectedStudent.admissionNumber }}</p></div><button type="button" class="modal-close" aria-label="Close" (click)="selectedStudent = null">×</button></header>@if (detailLoading) { <p>Loading student profile…</p> } @else { <div class="detail-body"><div class="detail-block"><span>Student</span><strong>{{ selectedStudent.gender | titlecase }} · Born {{ selectedStudent.dateOfBirth | date:'d MMMM yyyy' }}</strong><small>Admitted {{ selectedStudent.admittedAt | date:'d MMM yyyy' }}</small></div><div class="detail-block"><span>Class placement</span>@for (enrollment of selectedStudent.enrollments; track enrollment.id) { <strong>{{ enrollment.section.schoolClass.name }} · Section {{ enrollment.section.name }}</strong><small>{{ enrollment.academicYear.name }} · {{ enrollment.status | titlecase }}</small> } @empty { <small>No enrollment has been added.</small> }</div><div class="detail-block"><span>Guardians</span>@for (guardianLink of selectedStudent.guardians; track guardianLink.guardian.id) { <strong>{{ guardianLink.guardian.firstName }} {{ guardianLink.guardian.lastName }} <small>({{ guardianLink.relationship }})</small></strong><small>{{ guardianLink.guardian.phone }} · {{ guardianLink.guardian.email || 'No email' }}</small> } @empty { <small>No guardian linked.</small> }</div></div> }<footer class="modal-actions"><button class="button secondary-button" type="button" (click)="selectedStudent = null">Close profile</button></footer></section></div>
    }
  `,

})
export class StudentsPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly Math = Math;
  schoolName = 'School workspace';
  userInitials = 'SA';
  years: AcademicYear[] = [];
  classes: SchoolClass[] = [];
  summary: Summary = { activeStudents: 0, classes: 0, currentAcademicYear: null };
  result: StudentPage = { items: [], page: 1, pageSize: 10, total: 0, totalPages: 0 };
  loading = true;
  saving = false;
  error = '';
  search = '';
  yearFilter = '';
  sectionFilter = '';
  page = 1;
  studentFormOpen = false;
  setupOpen = false;
  detailLoading = false;
  selectedStudent: Student | null = null;
  private searchTimer?: ReturnType<typeof setTimeout>;

  newStudent = this.emptyStudent();
  newYear = { name: '', startDate: '', endDate: '', isCurrent: true };
  newClass = { name: '', sortOrder: 0 };
  newSection = { schoolClassId: '', name: '' };

  async ngOnInit(): Promise<void> {
    await this.loadWorkspace();
  }

  async loadWorkspace(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [dashboard, years, classes, summary] = await Promise.all([
        firstValueFrom(this.http.get<Dashboard>('/api/v1/school/dashboard')),
        firstValueFrom(this.http.get<AcademicYear[]>('/api/v1/school/academic-years')),
        firstValueFrom(this.http.get<SchoolClass[]>('/api/v1/school/classes')),
        firstValueFrom(this.http.get<Summary>('/api/v1/school/students/summary')),
      ]);
      this.schoolName = dashboard.school.name;
      this.years = years;
      this.classes = classes;
      this.summary = summary;
      if (!this.newStudent.academicYearId && summary.currentAcademicYear) this.newStudent.academicYearId = summary.currentAcademicYear.id;
      await this.loadStudents();
    } catch {
      this.error = 'The student workspace could not be loaded. Check your school access and try again.';
      this.loading = false;
    }
  }

  async loadStudents(): Promise<void> {
    this.loading = true;
    this.error = '';
    let params = new HttpParams().set('page', this.page).set('pageSize', 10);
    if (this.search.trim()) params = params.set('q', this.search.trim());
    if (this.yearFilter) params = params.set('academicYearId', this.yearFilter);
    if (this.sectionFilter) params = params.set('sectionId', this.sectionFilter);
    try {
      this.result = await firstValueFrom(this.http.get<StudentPage>('/api/v1/school/students', { params }));
    } catch {
      this.error = 'Student records could not be loaded. Please try again.';
    } finally {
      this.loading = false;
    }
  }

  onSearchChanged(): void {
    this.page = 1;
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.loadStudents(), 250);
  }

  applyFilters(): void {
    this.page = 1;
    void this.loadStudents();
  }

  async refresh(): Promise<void> {
    await this.loadWorkspace();
  }

  changePage(change: number): void {
    this.page = Math.max(1, this.result.page + change);
    void this.loadStudents();
  }

  initials(student: Student): string {
    return `${student.firstName.charAt(0)}${student.lastName.charAt(0)}`.toUpperCase();
  }

  async showStudent(student: Student): Promise<void> {
    this.selectedStudent = student;
    this.detailLoading = true;
    try {
      this.selectedStudent = await firstValueFrom(this.http.get<Student>(`/api/v1/school/students/${student.id}`));
    } catch {
      this.error = 'The student profile could not be loaded.';
    } finally {
      this.detailLoading = false;
    }
  }

  openStudentForm(): void {
    this.error = '';
    this.newStudent = this.emptyStudent();
    this.newStudent.academicYearId = this.summary.currentAcademicYear?.id ?? '';
    this.studentFormOpen = true;
  }

  async createStudent(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/students', {
        ...this.newStudent,
        middleName: this.newStudent.middleName || undefined,
        guardianEmail: this.newStudent.guardianEmail || undefined,
      }));
      this.studentFormOpen = false;
      this.page = 1;
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Student registration failed. Check the admission number, guardian phone, and class placement.');
    } finally {
      this.saving = false;
    }
  }

  async createYear(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/academic-years', this.newYear));
      this.newYear = { name: '', startDate: '', endDate: '', isCurrent: false };
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Academic year could not be added. Check the year dates and name.');
    } finally {
      this.saving = false;
    }
  }

  async createClass(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/classes', this.newClass));
      this.newClass = { name: '', sortOrder: this.classes.length + 1 };
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Class could not be added. Check that the name is unique.');
    } finally {
      this.saving = false;
    }
  }

  async createSection(): Promise<void> {
    if (!this.newSection.schoolClassId) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/classes/${this.newSection.schoolClassId}/sections`, { name: this.newSection.name }));
      this.newSection.name = '';
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Section could not be added. Check its name and selected class.');
    } finally {
      this.saving = false;
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }

  private emptyStudent() {
    return {
      admissionNumber: '', firstName: '', middleName: '', lastName: '', dateOfBirth: '', gender: '',
      academicYearId: '', sectionId: '', guardianFirstName: '', guardianLastName: '', guardianPhone: '',
      guardianEmail: '', guardianRelationship: '',
    };
  }

  private apiMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const response = error.error;
      if (typeof response === 'object' && response !== null && 'message' in response && typeof response.message === 'string') return response.message;
    }
    return fallback;
  }
}

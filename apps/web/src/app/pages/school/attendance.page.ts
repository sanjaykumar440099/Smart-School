import { DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

type MarkStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | null;
type AttendanceKind = 'STUDENT' | 'STAFF';
interface AcademicYear { id: string; name: string; isCurrent: boolean }
interface Section { id: string; name: string }
interface SchoolClass { id: string; name: string; sections: Section[] }
interface StudentRow {
  id: string;
  admissionNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  status: MarkStatus;
  note: string;
  markedAt: string | null;
}
interface StaffRow {
  id: string;
  employeeNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  type: string;
  designation: string;
  department: string | null;
  status: MarkStatus;
  note: string;
  markedAt: string | null;
}
interface SummaryCounts { PRESENT: number; ABSENT: number; LATE: number; EXCUSED: number; UNMARKED: number }
interface ReportRow extends Omit<SummaryCounts, 'UNMARKED'> { date: string; totalMarked: number }
interface Dashboard { school: { name: string } }

@Component({
  selector: 'app-attendance-page',
  imports: [DatePipe, FormsModule, RouterLink],
  template: `
    <div class="attendance-workspace">
      <aside class="attendance-sidebar">
        <a class="brand" routerLink="/school/dashboard"><span class="brand-mark">S</span><span><b>Smart School</b><small>ADMIN PORTAL</small></span></a>
        <div class="school-card"><span class="school-mark">{{ schoolName.charAt(0) || 'S' }}</span><span><b>{{ schoolName }}</b><small>School workspace</small></span></div>
        <p class="nav-heading">WORKSPACE</p>
        <nav aria-label="School navigation">
          <a routerLink="/school/dashboard">⌂ <span>Overview</span></a>
          <a routerLink="/school/students">♙ <span>Students</span></a>
          <a routerLink="/school/staff">♧ <span>Teachers &amp; staff</span></a>
          <a class="selected" routerLink="/school/attendance">◷ <span>Attendance</span></a>
          <a routerLink="/school/fees">▤ <span>Fees</span></a>
          <a routerLink="/school/examinations">▧ <span>Examinations</span></a>
          <a routerLink="/school/learning">✎ <span>Homework &amp; learning</span></a>
        </nav>
        <div class="sidebar-bottom"><div class="setup-hint"><span>◷</span><b>Make every day count</b><small>Record class and staff attendance, then review daily summaries.</small></div><button class="signout" type="button" (click)="logout()"><span class="user-mark">SA</span><span><b>School administrator</b><small>Sign out of workspace</small></span><i>⋯</i></button></div>
      </aside>

      <main class="attendance-main">
        <header class="topbar"><div class="crumb">School workspace <span>/</span> <b>Attendance</b></div><span class="school-name">{{ schoolName }}</span></header>
        <section class="content">
          @if (error) { <div class="error-banner" role="alert">{{ error }}<button type="button" aria-label="Dismiss" (click)="error = ''">×</button></div> }
          <div class="heading"><div><p class="eyebrow">DAILY SCHOOL RECORDS</p><h1>Attendance</h1><p>Mark student and staff attendance, then review daily records by date.</p></div><label class="date-picker">Attendance date<input name="attendanceDate" type="date" [(ngModel)]="attendanceDate" (ngModelChange)="onAttendanceDateChanged()" /></label></div>
          <div class="mode-tabs" role="tablist" aria-label="Attendance type"><button type="button" role="tab" [attr.aria-selected]="kind === 'STUDENT'" [class.active]="kind === 'STUDENT'" (click)="selectKind('STUDENT')">Student attendance</button><button type="button" role="tab" [attr.aria-selected]="kind === 'STAFF'" [class.active]="kind === 'STAFF'" (click)="selectKind('STAFF')">Staff attendance</button></div>
          @if (kind === 'STUDENT') { <div class="scope-bar"><label>Academic year<select name="yearId" [(ngModel)]="academicYearId" (ngModelChange)="onScopeChanged()"><option value="">Select academic year</option>@for (year of years; track year.id) { <option [value]="year.id">{{ year.name }}{{ year.isCurrent ? ' · Current' : '' }}</option> }</select></label><label>Class &amp; section<select name="sectionId" [(ngModel)]="sectionId" (ngModelChange)="onScopeChanged()"><option value="">Select section</option>@for (schoolClass of classes; track schoolClass.id) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label><span class="scope-note">Roster follows active enrollments</span></div> }

          <section class="stats-grid" aria-label="Attendance totals"><article class="stat present"><span>Present</span><b>{{ counts.PRESENT }}</b></article><article class="stat absent"><span>Absent</span><b>{{ counts.ABSENT }}</b></article><article class="stat late"><span>Late</span><b>{{ counts.LATE }}</b></article><article class="stat excused"><span>Excused</span><b>{{ counts.EXCUSED }}</b></article><article class="stat unmarked"><span>Not marked</span><b>{{ counts.UNMARKED }}</b></article></section>

          <section class="roster-card"><header class="card-head"><div><h2>{{ kind === 'STUDENT' ? 'Student roster' : 'Staff roster' }}</h2><p>{{ scopeDescription }} <span>·</span> {{ rosterCount }} people</p></div><div class="bulk-actions"><button type="button" (click)="markAll('PRESENT')" [disabled]="loading || !rosterCount">All present</button><button type="button" (click)="markAll('ABSENT')" [disabled]="loading || !rosterCount">All absent</button></div></header>
            <div class="table-scroll"><table><thead><tr>@if (kind === 'STUDENT') { <th>STUDENT</th><th>ADMISSION NO.</th> } @else { <th>STAFF MEMBER</th><th>EMPLOYEE ID</th> }<th>{{ kind === 'STUDENT' ? 'CLASS ROSTER' : 'ROLE' }}</th><th>ATTENDANCE</th><th>NOTE <small>Optional</small></th></tr></thead><tbody>
              @if (loading) { <tr><td colspan="5"><div class="empty"><span class="spinner"></span><b>Loading attendance roster</b><small>Getting the selected school records.</small></div></td></tr> }
              @else if (kind === 'STUDENT' && (!academicYearId || !sectionId)) { <tr><td colspan="5"><div class="empty"><span class="empty-icon">♙</span><b>Select an academic year and section</b><small>Students with active enrollments in that class will appear here.</small></div></td></tr> }
              @else if (!rosterCount) { <tr><td colspan="5"><div class="empty"><span class="empty-icon">◷</span><b>{{ kind === 'STUDENT' ? 'No active students in this section' : 'No active staff profiles yet' }}</b><small>{{ kind === 'STUDENT' ? 'Add student enrollments in Student Management before taking attendance.' : 'Add teachers and staff in the team directory before taking attendance.' }}</small></div></td></tr> }
              @else if (kind === 'STUDENT') { @for (student of students; track student.id) { <tr><td><div class="person"><span class="initials">{{ initials(student.firstName, student.lastName) }}</span><span><b>{{ student.firstName }} {{ student.middleName ? student.middleName + ' ' : '' }}{{ student.lastName }}</b><small>Active student</small></span></div></td><td><code>{{ student.admissionNumber }}</code></td><td><span class="roster-type">Enrolled</span></td><td><select class="mark-select" [class]="'mark-select status-' + (student.status || 'none').toLowerCase()" [name]="'student-status-' + student.id" [(ngModel)]="student.status"><option [ngValue]="null">Not marked</option><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option><option value="EXCUSED">Excused</option></select></td><td><input class="note-input" [name]="'student-note-' + student.id" placeholder="Add a note" maxlength="300" [(ngModel)]="student.note" /></td></tr> } }
              @else { @for (member of staff; track member.id) { <tr><td><div class="person"><span class="initials staff-avatar">{{ initials(member.firstName, member.lastName) }}</span><span><b>{{ member.firstName }} {{ member.middleName ? member.middleName + ' ' : '' }}{{ member.lastName }}</b><small>{{ member.department || 'School team' }}</small></span></div></td><td><code>{{ member.employeeNumber }}</code></td><td><span class="roster-type">{{ member.designation }}</span></td><td><select class="mark-select" [class]="'mark-select status-' + (member.status || 'none').toLowerCase()" [name]="'staff-status-' + member.id" [(ngModel)]="member.status"><option [ngValue]="null">Not marked</option><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option><option value="EXCUSED">Excused</option></select></td><td><input class="note-input" [name]="'staff-note-' + member.id" placeholder="Add a note" maxlength="300" [(ngModel)]="member.note" /></td></tr> } }
            </tbody></table></div><footer class="roster-footer"><span>{{ markedCount }} of {{ rosterCount }} marked · Changes are saved to this school’s attendance register.</span><button type="button" class="save-button" (click)="saveAttendance()" [disabled]="saving || loading || !markedCount">{{ saving ? 'Saving…' : 'Save attendance' }}</button></footer>
          </section>

          <section class="report-card"><header class="card-head"><div><h2>Attendance report</h2><p>Daily marked totals for the selected date range.</p></div><div class="report-filters"><label>From<input name="reportFrom" type="date" [(ngModel)]="reportFrom" /></label><label>To<input name="reportTo" type="date" [(ngModel)]="reportTo" /></label>@if (kind === 'STUDENT') { <label>Section<select name="reportSection" [(ngModel)]="reportSectionId"><option value="">All sections</option>@for (schoolClass of classes; track schoolClass.id) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label> }<button type="button" (click)="loadReport()" [disabled]="reportLoading">{{ reportLoading ? 'Loading…' : 'Run report' }}</button></div></header>
            <div class="table-scroll"><table class="report-table"><thead><tr><th>DATE</th><th>PRESENT</th><th>ABSENT</th><th>LATE</th><th>EXCUSED</th><th>TOTAL MARKED</th></tr></thead><tbody>@if (reportLoading) { <tr><td colspan="6"><div class="empty compact"><span class="spinner"></span><b>Loading report</b></div></td></tr> } @else if (!reportRows.length) { <tr><td colspan="6"><div class="empty compact"><b>No attendance records in this range</b><small>Recorded totals will appear after attendance is saved.</small></div></td></tr> } @else { @for (row of reportRows; track row.date) { <tr><td><b>{{ row.date | date:'EEE, d MMM yyyy' }}</b></td><td>{{ row.PRESENT }}</td><td>{{ row.ABSENT }}</td><td>{{ row.LATE }}</td><td>{{ row.EXCUSED }}</td><td><b>{{ row.totalMarked }}</b></td></tr> } }</tbody></table></div>
          </section>
        </section>
      </main>
    </div>
  `,

})
export class AttendancePage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly Math = Math;
  schoolName = 'School workspace';
  kind: AttendanceKind = 'STUDENT';
  attendanceDate = this.today();
  reportFrom = this.daysAgo(6);
  reportTo = this.today();
  academicYearId = '';
  sectionId = '';
  reportSectionId = '';
  years: AcademicYear[] = [];
  classes: SchoolClass[] = [];
  students: StudentRow[] = [];
  staff: StaffRow[] = [];
  reportRows: ReportRow[] = [];
  loading = true;
  reportLoading = false;
  saving = false;
  error = '';

  async ngOnInit(): Promise<void> { await this.loadWorkspace(); }

  get rosterCount(): number { return this.kind === 'STUDENT' ? this.students.length : this.staff.length; }
  get markedCount(): number { return this.rosterCount - this.counts.UNMARKED; }
  get scopeDescription(): string {
    if (this.kind === 'STAFF') return this.attendanceDate;
    const schoolClass = this.classes.find((item) => item.sections.some((section) => section.id === this.sectionId));
    const section = schoolClass?.sections.find((item) => item.id === this.sectionId);
    const year = this.years.find((item) => item.id === this.academicYearId);
    return [year?.name, schoolClass?.name, section?.name, this.attendanceDate].filter(Boolean).join(' · ') || 'Choose a class and date';
  }
  get counts(): SummaryCounts {
    const result: SummaryCounts = { PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0, UNMARKED: 0 };
    const roster = this.kind === 'STUDENT' ? this.students : this.staff;
    for (const row of roster) {
      if (row.status) result[row.status] += 1;
      else result.UNMARKED += 1;
    }
    return result;
  }

  async loadWorkspace(): Promise<void> {
    this.error = '';
    try {
      const [dashboard, years, classes] = await Promise.all([
        firstValueFrom(this.http.get<Dashboard>('/api/v1/school/dashboard')),
        firstValueFrom(this.http.get<AcademicYear[]>('/api/v1/school/academic-years')),
        firstValueFrom(this.http.get<SchoolClass[]>('/api/v1/school/classes')),
      ]);
      this.schoolName = dashboard.school.name;
      this.years = years;
      this.classes = classes;
      this.academicYearId = years.find((year) => year.isCurrent)?.id ?? years[0]?.id ?? '';
      this.sectionId = classes[0]?.sections[0]?.id ?? '';
      this.reportSectionId = this.sectionId;
      await Promise.all([this.loadRoster(), this.loadReport()]);
    } catch {
      this.error = 'The attendance workspace could not be loaded. Check your school access and try again.';
      this.loading = false;
    }
  }

  async loadRoster(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      if (this.kind === 'STUDENT') {
        if (!this.academicYearId || !this.sectionId) {
          this.students = [];
          return;
        }
        const params = new HttpParams().set('academicYearId', this.academicYearId).set('sectionId', this.sectionId).set('date', this.attendanceDate);
        const response = await firstValueFrom(this.http.get<{ students: StudentRow[] }>('/api/v1/school/attendance/students/roster', { params }));
        this.students = response.students;
      } else {
        const params = new HttpParams().set('date', this.attendanceDate);
        const response = await firstValueFrom(this.http.get<{ staff: StaffRow[] }>('/api/v1/school/attendance/staff/roster', { params }));
        this.staff = response.staff;
      }
    } catch {
      this.error = 'The attendance roster could not be loaded.';
    } finally { this.loading = false; }
  }

  async loadReport(): Promise<void> {
    this.reportLoading = true;
    this.error = '';
    let params = new HttpParams().set('kind', this.kind).set('from', this.reportFrom).set('to', this.reportTo);
    if (this.kind === 'STUDENT' && this.academicYearId) params = params.set('academicYearId', this.academicYearId);
    if (this.kind === 'STUDENT' && this.reportSectionId) params = params.set('sectionId', this.reportSectionId);
    try {
      const response = await firstValueFrom(this.http.get<{ rows: ReportRow[] }>('/api/v1/school/attendance/reports', { params }));
      this.reportRows = response.rows;
    } catch {
      this.error = 'The attendance report could not be loaded. Choose a date range of at most one year.';
    } finally { this.reportLoading = false; }
  }

  async selectKind(kind: AttendanceKind): Promise<void> {
    this.kind = kind;
    await Promise.all([this.loadRoster(), this.loadReport()]);
  }
  async onScopeChanged(): Promise<void> {
    this.reportSectionId = this.sectionId;
    await Promise.all([this.loadRoster(), this.loadReport()]);
  }
  async onAttendanceDateChanged(): Promise<void> { await this.loadRoster(); }
  markAll(status: Exclude<MarkStatus, null>): void {
    const roster = this.kind === 'STUDENT' ? this.students : this.staff;
    for (const row of roster) row.status = status;
  }
  initials(firstName: string, lastName: string): string { return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase(); }

  async saveAttendance(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      if (this.kind === 'STUDENT') {
        const records = this.students.filter((row) => row.status).map((row) => ({ studentId: row.id, status: row.status, note: row.note || undefined }));
        await firstValueFrom(this.http.post('/api/v1/school/attendance/students/mark', {
          academicYearId: this.academicYearId, sectionId: this.sectionId, date: this.attendanceDate, records,
        }));
      } else {
        const records = this.staff.filter((row) => row.status).map((row) => ({ staffMemberId: row.id, status: row.status, note: row.note || undefined }));
        await firstValueFrom(this.http.post('/api/v1/school/attendance/staff/mark', { date: this.attendanceDate, records }));
      }
      await Promise.all([this.loadRoster(), this.loadReport()]);
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Attendance could not be saved. Review the roster and try again.');
    } finally { this.saving = false; }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }

  private today(): string {
    const date = new Date();
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private daysAgo(days: number): string {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private apiMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const response = error.error;
      if (typeof response === 'object' && response !== null && 'message' in response && typeof response.message === 'string') return response.message;
    }
    return fallback;
  }
}

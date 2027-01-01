import {ClassesService} from '../academics/classes/services/classes.service';
import {SchoolDashboardService} from '../services/school-dashboard.service';
import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';
import { canPerform } from '../../../core/navigation/sidebar.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { AttendanceService } from '../services/attendance.service';
import { DatePickerComponent } from '../students/date-picker/date-picker.component';
import { DatePipe } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

type MarkStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED' | null;
type AttendanceKind = 'STUDENT' | 'STAFF';
interface AcademicYear {
  id: string;
  name: string;
  isCurrent: boolean;
}
interface Section {
  id: string;
  name: string;
}
interface SchoolClass {
  id: string;
  name: string;
  sections: Section[];
}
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
  until?: string | null;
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
interface SummaryCounts {
  PRESENT: number;
  ABSENT: number;
  LATE: number;
  EXCUSED: number;
  UNMARKED: number;
}
interface ReportRow extends Omit<SummaryCounts, 'UNMARKED'> {
  date: string;
  totalMarked: number;
}

@Component({
  selector: 'app-attendance-page',
  imports: [TranslatePipe, DatePipe, FormsModule, DatePickerComponent],
  templateUrl: './attendance.page.html',

  styleUrl: './attendance.page.scss',
})
export class AttendancePage implements OnInit {
  private readonly grades=inject(ClassesService);
  private readonly yearContext=inject(SchoolDashboardService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly manage = canPerform('school:attendance:manage');
  readonly canWrite = () => this.sessions.session()?.role === 'SCHOOL_ADMIN' && this.manage();

  readonly language = inject(LanguageService);
  private readonly api = inject(AttendanceService);
  private readonly router = inject(Router);
  private readonly route=inject(ActivatedRoute);
  private readonly sessions = inject(SessionService);
  readonly Math = Math;
  private readonly branding = inject(TenantBrandingService);
  get schoolName() {
    return this.branding.schoolName();
  }
  teachers: { id: string; firstName: string; lastName: string; employeeNumber: string }[] = [];
  ownerId = '';
  room = '';
  async setOwner() {
    if (
      !this.canWrite() ||
      this.kind !== 'STUDENT' ||
      this.saving ||
      this.loading ||
      !this.ownerId ||
      !this.room.trim()
    )
      return;
    this.saving = true;
    this.error = this.feedback = '';
    try {
      await firstValueFrom(
        this.api.post('/attendance/students/owner', {
          academicYearId: this.academicYearId,
          sectionId: this.sectionId,
          staffMemberId: this.ownerId,
          room: this.room.trim(),
        }),
      );
      this.feedback = this.hi ? 'कक्षा शिक्षक सहेजा गया।' : 'Class teacher saved.';
    } catch {
      this.error = this.hi
        ? 'शिक्षक और कक्ष की जाँच करें।'
        : 'Check the assignment and use a unique room for this year.';
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }
  policy = { enabled: false, startTime: '08:00', minutes: 30 };
  schoolToday = '';
  extraMinutes = 15;
  get hi() {
    return this.language.currentLanguage() === 'hi';
  }
  async updateWindow(member?: StaffRow, revoke = false) {
    if (this.kind !== 'STAFF' || !this.canWrite() || this.loading || this.saving) return;
    if (member && this.attendanceDate !== this.schoolToday) return;
    this.feedback = '';
    this.saving = true;
    this.error = '';
    try {
      const response = await firstValueFrom(
        this.api.post<{ until: string }>(
          member ? '/attendance/staff/extension' : '/attendance/staff/window',
          member ? { staffMemberId: member.id, minutes: revoke ? 0 : this.extraMinutes } : { ...this.policy },
        ),
      );
      if (member) member.until = revoke ? null : response.until;
      this.feedback = this.hi ? 'उपस्थिति का समय अपडेट हुआ।' : 'Check-in settings saved.';
    } catch {
      this.error = this.hi
        ? 'समय और अवधि जाँचें और फिर प्रयास करें।'
        : 'Check the start time and duration, then try again.';
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }
  feedback = '';
  private loadId = 0;
  private previous = new Map<string, string>();
  private savedState(row: StaffRow) {
    return JSON.stringify([row.status, row.note]);
  }
  get hasChanges() {
    return this.staff.some((row) => row.status && this.previous.get(row.id) !== this.savedState(row));
  }
  kind: AttendanceKind = 'STUDENT';
  attendanceDate = this.today();
  reportFrom = this.daysAgo(6);
  reportTo = this.today();
  get selectedYearLabel(){return this.years.find(y=>y.id===this.academicYearId)?.name}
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

  async ngOnInit(): Promise<void> {
    await this.loadWorkspace();
  }

  get rosterCount(): number {
    return this.kind === 'STUDENT' ? this.students.length : this.staff.length;
  }
  get markedCount(): number {
    return this.rosterCount - this.counts.UNMARKED;
  }
  get scopeDescription(): string {
    if (this.kind === 'STAFF') return this.attendanceDate;
    const schoolClass = this.classes.find((item) =>
      item.sections.some((section) => section.id === this.sectionId),
    );
    const section = schoolClass?.sections.find((item) => item.id === this.sectionId);
    const year = this.years.find((item) => item.id === this.academicYearId);
    return (
      [year?.name, schoolClass?.name, section?.name, this.attendanceDate].filter(Boolean).join(' · ') ||
      'Choose a class and date'
    );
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
      const [years] = await Promise.all([
        firstValueFrom(this.api.get<AcademicYear[]>('/academic-years')),
      ]);
      this.years = years;
      this.classes = await this.grades.active(this.yearContext.preferredYear(years));
      this.academicYearId = this.yearContext.preferredYear(years);
      const target=this.route.snapshot.queryParamMap.get('sectionId');
      this.sectionId = this.classes.flatMap(c=>c.sections).find(s=>s.id===target)?.id??this.classes[0]?.sections[0]?.id??'';
      this.reportSectionId = this.sectionId;
      await Promise.all([this.loadRoster(), this.loadReport()]);
    } catch {
      this.error = 'The attendance workspace could not be loaded. Check your school access and try again.';
      this.loading = false;
    } finally {
      this.changes.markForCheck();
    }
  }

  async loadRoster(): Promise<void> {
    const request = ++this.loadId;
    this.staff = [];
    this.students = [];
    this.teachers = [];
    this.loading = true;
    this.error = '';
    try {
      if (this.kind === 'STUDENT') {
        if (!this.academicYearId || !this.sectionId) {
          this.students = [];
          return;
        }
        const params = new HttpParams()
          .set('academicYearId', this.academicYearId)
          .set('sectionId', this.sectionId)
          .set('date', this.attendanceDate);
        const response = await firstValueFrom(
          this.api.get<{
            students: StudentRow[];
            teachers?: AttendancePage['teachers'];
            homeroom?: { staffMemberId: string; room: string };
          }>('/attendance/students/roster', { params }),
        );
        if (request === this.loadId) {
          this.students = response.students;
          this.teachers = response.teachers ?? [];
          this.ownerId =
            response.homeroom?.staffMemberId ??
            (this.teachers.length === 1 ? (this.teachers[0]?.id ?? '') : '');
          this.room = response.homeroom?.room ?? '';
        }
      } else {
        const params = new HttpParams().set('date', this.attendanceDate);
        const response = await firstValueFrom(
          this.api.get<{
            staff: StaffRow[];
            policy: { enabled: boolean; startTime: string; minutes: number };
            today: string;
          }>('/attendance/staff/roster', { params }),
        );
        if (request !== this.loadId) return;
        this.staff = response.staff;
        this.previous = new Map(this.staff.map((row) => [row.id, this.savedState(row)]));
        const { enabled, startTime, minutes } = response.policy;
        this.policy = { enabled, startTime, minutes };
        this.schoolToday = response.today;
        this.feedback = '';
      }
    } catch {
      this.error = 'The attendance roster could not be loaded.';
    } finally {
      if (request === this.loadId) this.loading = false;
      this.changes.markForCheck();
    }
  }

  async loadReport(): Promise<void> {
    this.reportLoading = true;
    this.error = '';
    let params = new HttpParams()
      .set('kind', this.kind)
      .set('from', this.reportFrom)
      .set('to', this.reportTo);
    if (this.kind === 'STUDENT' && this.academicYearId)
      params = params.set('academicYearId', this.academicYearId);
    if (this.kind === 'STUDENT' && this.reportSectionId)
      params = params.set('sectionId', this.reportSectionId);
    try {
      const response = await firstValueFrom(
        this.api.get<{ rows: ReportRow[] }>('/attendance/reports', { params }),
      );
      this.reportRows = response.rows;
    } catch {
      this.error = 'The attendance report could not be loaded. Choose a date range of at most one year.';
    } finally {
      this.reportLoading = false;
      this.changes.markForCheck();
    }
  }

  async selectKind(kind: AttendanceKind): Promise<void> {
    this.kind = kind;
    await Promise.all([this.loadRoster(), this.loadReport()]);
  }
  async onScopeChanged(): Promise<void> {
    this.reportSectionId = this.sectionId;
    await Promise.all([this.loadRoster(), this.loadReport()]);
  }
  async onAttendanceDateChanged(): Promise<void> {
    if (!this.attendanceDate) {
      this.loadId++;
      this.students = [];
      this.staff = [];
      this.loading = false;
      return;
    }
    await this.loadRoster();
  }
  markAll(status: Exclude<MarkStatus, null>): void {
    if (this.kind !== 'STAFF') return;
    for (const row of this.staff) if (!row.status) row.status = status;
  }
  initials(firstName: string, lastName: string): string {
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  }

  async saveAttendance(): Promise<void> {
    if (this.kind !== 'STAFF' || this.loading || this.saving || !this.hasChanges || !this.canWrite()) return;
    this.saving = true;
    this.error = '';
    try {
      const records = this.staff
        .filter((row) => row.status && this.previous.get(row.id) !== this.savedState(row))
        .map((row) => ({
          staffMemberId: row.id,
          expectedMarkedAt: row.markedAt ?? undefined,
          status: row.status,
          note: row.note || undefined,
        }));
      await firstValueFrom(this.api.post('/attendance/staff/mark', { date: this.attendanceDate, records }));
      await Promise.all([this.loadRoster(), this.loadReport()]);
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Attendance could not be saved. Review the roster and try again.');
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }

  private today(): string {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  }

  private daysAgo(days: number): string {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private apiMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const response = error.error;
      if (
        typeof response === 'object' &&
        response !== null &&
        'message' in response &&
        typeof response.message === 'string'
      )
        return response.message;
    }
    return fallback;
  }
}

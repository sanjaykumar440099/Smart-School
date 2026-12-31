import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';
import { canPerform } from '../../../core/navigation/sidebar.service';
import { StudentDocumentsComponent } from './documents/student-documents.component';
import { DatePickerComponent } from './date-picker/date-picker.component';
import { GuardianContactComponent, type GuardianContact } from './guardian-contact/guardian-contact.component';
import { AdmissionsComponent } from '../admissions/admissions.component';
import type { AdmissionLead } from '../services/admissions.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { ChangeDetectorRef } from '@angular/core';
import { StudentsService } from '../services/students.service';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

interface AcademicYear { id: string; name: string; startDate: string; endDate: string; isCurrent: boolean }
interface SchoolClass { id: string; name: string; sortOrder: number; sections: Section[] }
interface Section { id: string; name: string; schoolClassId?: string }
interface Enrollment {
  id: string;
  status: string;
  academicYear: { id: string; name: string; isCurrent?: boolean };
  section: { id: string; name: string; schoolClass: { id: string; name: string } };
}
interface GuardianLink { relationship: string; isPrimary?: boolean; guardian: GuardianContact }
interface Student {
  aadhaarAvailable?: boolean | null;
  aadhaarLastFour?: string | null;
  id: string;
  admissionNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  dateOfBirth: string;
  gender: string;
  status: string;
  admittedAt: string;
  updatedAt?: string;
  primaryGuardian?: GuardianLink | null;
  guardians?: GuardianLink[];
  enrollments: Enrollment[];
}
interface StudentPage { items: Student[]; page: number; pageSize: number; total: number; totalPages: number }
interface Summary { activeStudents: number; classes: number; currentAcademicYear: { id: string; name: string } | null }

@Component({
  selector: 'app-students-page',
  imports: [AdmissionsComponent, DatePickerComponent, StudentDocumentsComponent, GuardianContactComponent, RouterLink, TranslatePipe, DatePipe, FormsModule, TitleCasePipe],
  templateUrl: './students.page.html',


  styleUrl: './students.page.scss',
})
export class StudentsPage implements OnInit {
  assignRide = false;
  rides: {id:string;academicYear:{name:string};route:{name:string;vehicle:{registrationNumber:string;busNumber:string};driver:{firstName:string;lastName:string;phone:string}};pickupStop:{name:string;scheduledTime:string};dropoffStop:{name:string;dropTime:string|null}}[] = [];
  readonly canTransport = canPerform('school:transport:manage');
  readonly canWrite = canPerform('school:students:manage');

  readonly language = inject(LanguageService);
  private readonly api = inject(StudentsService);
  private readonly changes = inject(ChangeDetectorRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  readonly Math = Math;
  private readonly branding = inject(TenantBrandingService);
  get schoolName() { return this.branding.schoolName(); }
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
  private readonly params = toSignal(this.route.queryParamMap, {requireSync: true});
  get admissionsOpen(): boolean {
    return this.params().get('view') === 'admissions';
  }
  lead?: AdmissionLead;
  studentFormOpen = false;
  setupOpen = false;
  setupSuccess = '';
  detailLoading = false;
  profileDraft: { firstName: string; middleName: string; lastName: string; dateOfBirth: string; gender: string } | null = null;
  profileMessage = '';
  profileConflict = false;
  private detailRequest = 0;

  closeProfile(): void {
    if (this.saving) return;
    this.detailRequest++;
    this.selectedStudent = null;
    this.profileDraft = null;
    this.profileMessage = '';
  }

  editProfile(student: Student): void {
    this.profileMessage = '';
    this.profileConflict = false;
    this.profileDraft = { firstName: student.firstName, middleName: student.middleName ?? '',
      lastName: student.lastName, dateOfBirth: student.dateOfBirth.slice(0, 10), gender: student.gender };
  }

  async saveProfile(): Promise<void> {
    const student = this.selectedStudent;
    const draft = this.profileDraft;
    if (!student?.updatedAt || !draft || this.saving || this.profileConflict) return;
    if (!draft.firstName.trim() || !draft.lastName.trim() || !draft.dateOfBirth || new Date(draft.dateOfBirth) > new Date()) {
      this.profileMessage = 'profile_invalid';
      return;
    }
    this.saving = true;
    this.profileMessage = '';
    try {
      const changes = await firstValueFrom(this.api.put<Pick<Student, keyof typeof draft | 'updatedAt'>>(
        '/students/' + student.id + '/profile', { ...draft, expectedUpdatedAt: student.updatedAt }));
      this.selectedStudent = { ...student, ...changes };
      this.profileDraft = null;
      this.profileMessage = 'profile_saved';
      await this.loadStudents();
    } catch (error) {
      const status = (error as { status?: number })?.status;
      this.profileConflict = status === 409;
      this.profileMessage = this.profileConflict ? 'profile_conflict' : status === 400 ? 'profile_invalid' : 'profile_failed';
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }
  selectedStudent: Student | null = null;
  private searchTimer?: ReturnType<typeof setTimeout>;

  newStudent = this.emptyStudent();
  newYear = { name: '', startDate: '', endDate: '', isCurrent: true };
  newClass = { name: '', sortOrder: 0 };
  newSection = { schoolClassId: '', name: '' };
  readonly today = this.localDate(new Date());
  yearDropdownOpen = false;
  customYearMode = false;
  readonly yearOptions = (() => {
    const now = new Date();
    // Academic years run April (month index 3) through March; advance on April 1.
    const academicStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
    return Array.from({ length: 5 }, (_, index) => {
      const startYear = academicStartYear - index;
      const endYear = startYear + 1;
      const defaultStart = `${startYear}-04-01`;
      return {
        label: `${startYear}–${endYear}`,
        startDate: defaultStart > this.today ? this.today : defaultStart,
        endDate: `${endYear}-03-31`,
      };
    });
  })();

  selectYearOption(option: { label: string; startDate: string; endDate: string }): void {
    this.customYearMode = false;
    this.newYear.name = option.label;
    this.newYear.startDate = option.startDate;
    this.newYear.endDate = option.endDate;
    this.yearDropdownOpen = false;
  }

  enableCustomYear(): void {
    this.customYearMode = true;
    this.newYear.name = '';
    this.yearDropdownOpen = false;
  }

  get minYearEndDate(): string {
    if (!this.newYear.startDate) return '';
    const [year, month, day] = this.newYear.startDate.split('-').map(Number);
    const next = new Date(year, month - 1, day + 1);
    return this.localDate(next);
  }

  async ngOnInit(): Promise<void> {
    await this.loadWorkspace();
    if (this.route.snapshot.data['admission'] && !this.error) this.openStudentForm();
    this.changes.markForCheck();
  }

  async loadWorkspace(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [years, classes, summary] = await Promise.all([
        firstValueFrom(this.api.get<AcademicYear[]>('/academic-years')),
        firstValueFrom(this.api.get<SchoolClass[]>('/classes')),
        firstValueFrom(this.api.get<Summary>('/students/summary')),
      ]);
      this.years = years;
      this.classes = classes;
      this.summary = summary;
      if (!this.newStudent.academicYearId && summary.currentAcademicYear) this.newStudent.academicYearId = summary.currentAcademicYear.id;
      await this.loadStudents();
    } catch {
      this.error = 'The student workspace could not be loaded. Check your school access and try again.';
      this.loading = false;
      this.changes.markForCheck();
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
      this.result = await firstValueFrom(this.api.get<StudentPage>('/students', { params }));
    } catch {
      this.error = 'Student records could not be loaded. Please try again.';
    } finally {
      this.loading = false;
      this.changes.markForCheck();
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

  async guardianSaved(student: Student): Promise<void> {
    await Promise.all([this.showStudent(student), this.loadStudents()]);
    if (this.selectedStudent?.id === student.id && !this.profileMessage) this.profileMessage = 'guardian_saved';
    this.changes.markForCheck();
  }

  async showStudent(student: Student): Promise<void> {
    const request = ++this.detailRequest;
    this.profileDraft = null;
    this.profileMessage = '';
    this.profileConflict = false;
    this.rides = [];
    if (this.canTransport()) {
      void firstValueFrom(this.api.get<typeof this.rides>('/transport/students/' + student.id)).then(rides => {
        if (request === this.detailRequest) {
          this.rides = rides;
          this.changes.markForCheck();
        }
      }).catch(() => { /* Student details remain available if transport is disabled. */ });
    }
    this.selectedStudent = student;
    this.detailLoading = true;
    try {
      const detail = await firstValueFrom(this.api.get<Student>(`/students/${student.id}`));
      if (request === this.detailRequest) this.selectedStudent = detail;
    } catch {
      if (request === this.detailRequest) this.profileMessage = 'profile_load_failed';
    } finally {
      if (request === this.detailRequest) this.detailLoading = false;
      this.changes.markForCheck();
    }
  }

  openStudentForm(lead?: AdmissionLead): void {
    this.assignRide = false;
    this.lead = lead;
    this.error = '';
    this.newStudent = this.emptyStudent();
    this.newStudent.academicYearId = this.summary.currentAcademicYear?.id ?? '';
    if (lead) {
      const digits = lead.phone.replace(/\D/g, '');
      this.newStudent.guardianPhone = digits.length > 10 ? digits.slice(-10) : digits;
      this.newStudent.guardianEmail = lead.email;
    }
    this.studentFormOpen = true;
  }

  onGuardianPhoneInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digits = input.value.replace(/\D/g, '').slice(0, 10);
    input.value = digits;
    this.newStudent.guardianPhone = digits;
  }

  closeAdmission(): void {
    this.newStudent.aadhaarNumber = '';
    this.studentFormOpen = false;
    if (this.route.snapshot.data['admission']) {
      void this.router.navigateByUrl('/school/students', { replaceUrl: true });
    }
  }

  async createStudent(): Promise<void> {
    if (this.saving) return;
    this.saving = true;
    this.error = '';
    try {
      const created = await firstValueFrom(this.api.post<{id:string}>('/students', {
        ...this.newStudent,
        aadhaarNumber: this.newStudent.aadhaarAvailable ? this.newStudent.aadhaarNumber : undefined,
        admissionCaseId: this.lead?.id,
        middleName: this.newStudent.middleName || undefined,
        guardianPhone: this.newStudent.guardianPhone.replace(/\D/g, '').slice(0, 10),
        guardianEmail: this.newStudent.guardianEmail.trim() || undefined,
      }));
      if (this.assignRide && this.canTransport()) {
        this.newStudent.aadhaarNumber = '';
        this.studentFormOpen = false;
        await this.router.navigate(['/school/transport/students'], {queryParams:{studentId:created.id}});
        return;
      }
      if (this.admissionsOpen) await this.router.navigateByUrl('/school/students', {replaceUrl:true});
      this.closeAdmission();
      if (this.route.snapshot.data['admission']) return;
      this.page = 1;
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Student registration failed. Check the admission number, guardian phone, and class placement.');
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }

  openSetup(): void {
    this.error = '';
    this.setupSuccess = '';
    this.yearDropdownOpen = false;
    this.setupOpen = true;
  }

  closeSetup(): void {
    this.yearDropdownOpen = false;
    this.setupOpen = false;
  }

  async createYear(): Promise<void> {
    if (this.saving) return;
    const trimmedName = this.newYear.name.trim();
    if (!trimmedName || !this.newYear.startDate || !this.newYear.endDate) {
      this.error = 'Choose an academic year name, start date, and end date.';
      this.setupSuccess = '';
      this.changes.markForCheck();
      return;
    }
    if (this.years.some((year) => year.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
      this.error = `Academic year "${trimmedName}" already exists.`;
      this.setupSuccess = '';
      this.changes.markForCheck();
      return;
    }
    if (this.newYear.startDate > this.today) {
      this.error = 'Start date must be today or a past date.';
      this.setupSuccess = '';
      this.changes.markForCheck();
      return;
    }
    if (this.newYear.endDate <= this.newYear.startDate) {
      this.error = 'End date must be after the start date.';
      this.setupSuccess = '';
      this.changes.markForCheck();
      return;
    }
    this.saving = true;
    this.error = '';
    this.setupSuccess = '';
    try {
      await firstValueFrom(this.api.post('/academic-years', { ...this.newYear, name: trimmedName }));
      this.newYear = { name: '', startDate: '', endDate: '', isCurrent: false };
      this.customYearMode = false;
      this.yearDropdownOpen = false;
      await this.loadWorkspace();
      this.setupSuccess = `Academic year "${trimmedName}" added.`;
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Academic year could not be added. Check the year dates and name.');
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }

  async createClass(): Promise<void> {
    if (this.saving) return;
    const trimmedName = this.newClass.name.trim();
    if (!trimmedName) {
      this.error = 'Enter a class name.';
      this.setupSuccess = '';
      this.changes.markForCheck();
      return;
    }
    if (this.classes.some((schoolClass) => schoolClass.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
      this.error = `Class "${trimmedName}" already exists.`;
      this.setupSuccess = '';
      this.changes.markForCheck();
      return;
    }
    this.saving = true;
    this.error = '';
    this.setupSuccess = '';
    try {
      await firstValueFrom(this.api.post('/classes', { name: trimmedName, sortOrder: Number(this.newClass.sortOrder) || 0 }));
      this.newClass = { name: '', sortOrder: this.classes.length + 1 };
      await this.loadWorkspace();
      this.setupSuccess = `Class "${trimmedName}" added.`;
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Class could not be added. Check that the name is unique.');
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }

  async createSection(): Promise<void> {
    if (this.saving) return;
    const trimmedName = this.newSection.name.trim();
    if (!this.newSection.schoolClassId || !trimmedName) {
      this.error = 'Choose a class and enter a section name.';
      this.setupSuccess = '';
      this.changes.markForCheck();
      return;
    }
    const targetClass = this.classes.find((schoolClass) => schoolClass.id === this.newSection.schoolClassId);
    if (targetClass?.sections.some((section) => section.name.trim().toLowerCase() === trimmedName.toLowerCase())) {
      this.error = `Section "${trimmedName}" already exists in ${targetClass.name}.`;
      this.setupSuccess = '';
      this.changes.markForCheck();
      return;
    }
    this.saving = true;
    this.error = '';
    this.setupSuccess = '';
    try {
      await firstValueFrom(this.api.post(`/classes/${this.newSection.schoolClassId}/sections`, { name: trimmedName }));
      this.newSection.name = '';
      await this.loadWorkspace();
      this.setupSuccess = `Section "${trimmedName}" added.`;
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Section could not be added. Check its name and selected class.');
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }

  private localDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private emptyStudent() {
    return {
      aadhaarAvailable: true, aadhaarNumber: '', admissionNumber: '', firstName: '', middleName: '', lastName: '', dateOfBirth: '', gender: '',
      academicYearId: '', sectionId: '', guardianFirstName: '', guardianLastName: '', guardianPhone: '',
      guardianEmail: '', guardianRelationship: '',
    };
  }

  private apiMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const response = error.error;
      if (typeof response === 'object' && response !== null && 'message' in response) {
        if (typeof response.message === 'string') return response.message;
        if (Array.isArray(response.message) && response.message.length) return response.message.join(' ');
      }
    }
    return fallback;
  }
}

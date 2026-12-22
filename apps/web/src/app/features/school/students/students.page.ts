import { StudentsService } from '../services/students.service';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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
  templateUrl: './students.page.html',


  styleUrl: './students.page.scss',
})
export class StudentsPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  private readonly api = inject(StudentsService);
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
        firstValueFrom(this.api.get<Dashboard>('/dashboard')),
        firstValueFrom(this.api.get<AcademicYear[]>('/academic-years')),
        firstValueFrom(this.api.get<SchoolClass[]>('/classes')),
        firstValueFrom(this.api.get<Summary>('/students/summary')),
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
    } finally {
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

  async showStudent(student: Student): Promise<void> {
    this.selectedStudent = student;
    this.detailLoading = true;
    try {
      this.selectedStudent = await firstValueFrom(this.api.get<Student>(`/students/${student.id}`));
    } catch {
      this.error = 'The student profile could not be loaded.';
    } finally {
      this.detailLoading = false;
      this.changes.markForCheck();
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
      await firstValueFrom(this.api.post('/students', {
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
      this.changes.markForCheck();
    }
  }

  async createYear(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post('/academic-years', this.newYear));
      this.newYear = { name: '', startDate: '', endDate: '', isCurrent: false };
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Academic year could not be added. Check the year dates and name.');
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }

  async createClass(): Promise<void> {
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post('/classes', this.newClass));
      this.newClass = { name: '', sortOrder: this.classes.length + 1 };
      await this.loadWorkspace();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'Class could not be added. Check that the name is unique.');
    } finally {
      this.saving = false;
      this.changes.markForCheck();
    }
  }

  async createSection(): Promise<void> {
    if (!this.newSection.schoolClassId) return;
    this.saving = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post(`/classes/${this.newSection.schoolClassId}/sections`, { name: this.newSection.name }));
      this.newSection.name = '';
      await this.loadWorkspace();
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

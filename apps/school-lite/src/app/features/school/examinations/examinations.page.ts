import {SchoolDashboardService} from '../services/school-dashboard.service';
import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';
import { confirmAction } from '../../../../../../web/src/app/core/feedback/admin-alerts';
import { canPerform } from '../../../core/navigation/sidebar.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { ExaminationsService } from '../services/examinations.service';
import { DatePickerComponent } from '../students/date-picker/date-picker.component';
import { DatePipe, DecimalPipe, TitleCasePipe } from '@angular/common';
import { HttpParams } from '@angular/common/http';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

type ExamType = 'UNIT_TEST' | 'MID_TERM' | 'FINAL' | 'PRACTICAL' | 'OTHER';
type ExamStatus = 'DRAFT' | 'SCHEDULED' | 'MARKS_ENTRY' | 'COMPLETED';
type MarkStatus = 'SCORED' | 'ABSENT' | 'EXCUSED' | null;
interface AcademicYear { id: string; name: string; startDate: string; endDate: string; isCurrent: boolean }
interface SchoolClass { id: string; name: string; sections: { id: string; name: string }[] }
interface Subject { id: string; code: string; name: string }
interface GradeBand { id?: string; grade: string; minimumPercent: number }
interface Examination { id: string; academicYearId: string; name: string; type: ExamType; startDate: string; endDate: string; status: ExamStatus; academicYear: { id: string; name: string }; gradeBands: GradeBand[]; _count: { schedules: number } }
interface Schedule { id: string; examDate: string; startTime: string; durationMinutes: number; maximumMarks: number | string; passingMarks: number | string; subject: Subject; section: { id: string; name: string; schoolClass: { name: string } }; _count?: { marks: number } }
interface ExamStudent { id: string; admissionNumber: string; firstName: string; middleName: string | null; lastName: string; marks: number | null; status: MarkStatus; note: string }
interface ReportStudent { id: string; admissionNumber: string; firstName: string; middleName: string | null; lastName: string; complete: boolean; totalMarks: number; maximumMarks: number; percentage: number | null; grade: string | null; passed: boolean | null; results: { subject: Subject; marks: number | null; maximumMarks: number; status: MarkStatus }[] }
interface ReportData { summary: { students: number; complete: number; incomplete: number; passed: number; failed: number; averagePercentage: number | null }; subjectPerformance: { subject: Subject; maximumMarks: number; studentsMarked: number; averageMarks: number | null; highestMarks: number | null; lowestMarks: number | null }[]; students: ReportStudent[] }

@Component({
  selector: 'app-examinations-page',
  imports: [TranslatePipe, DatePipe, DecimalPipe, FormsModule, TitleCasePipe, DatePickerComponent],
  templateUrl: './examinations.page.html',


  styleUrl: './examinations.page.scss',
})
export class ExaminationsPage implements OnInit {
  private readonly yearContext=inject(SchoolDashboardService);
  private readonly changes = inject(ChangeDetectorRef);
  readonly canWrite = canPerform('school:exams:manage');

  readonly language = inject(LanguageService);
  private readonly api = inject(ExaminationsService);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  private readonly branding = inject(TenantBrandingService);
  get schoolName() { return this.branding.schoolName(); }
  years: AcademicYear[] = [];
  classes: SchoolClass[] = [];
  subjects: Subject[] = [];
  examinations: Examination[] = [];
  schedules: Schedule[] = [];
  markStudents: ExamStudent[] = [];
  report: ReportData | null = null;
  selectedExamId = '';
  reportSectionId = '';
  activeSchedule: Schedule | null = null;
  gradeExam: Examination | null = null;
  gradeDraft = '';
  view: 'exams' | 'schedule' | 'reports' = 'exams';
  loading = true;
  saving = false;
  marksLoading = false;
  reportLoading = false;
  showCreate = false;
  error = '';
  success = '';
  examForm = { name: '', academicYearId: '', type: 'MID_TERM' as ExamType, startDate: '', endDate: '' };
  scheduleForm = { sectionId: '', subjectId: '', examDate: '', startTime: '09:00', durationMinutes: 60, maximumMarks: 100, passingMarks: 35 };

  async ngOnInit(): Promise<void> { await this.loadWorkspace(); }
  get selectedExam(): Examination | undefined { return this.examinations.find((exam) => exam.id === this.selectedExamId); }
  get markCount(): number { return this.markStudents.filter((student) => student.status !== null).length; }

  async loadWorkspace(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const data = await firstValueFrom(this.api.get<{ academicYears: AcademicYear[]; classes: SchoolClass[]; subjects: Subject[]; examinations: Examination[] }>('/examinations'));
      this.years = data.academicYears;
      this.classes = data.classes;
      this.subjects = data.subjects;
      this.examinations = data.examinations.filter(item=>item.academicYearId===this.yearContext.preferredYear(this.years));
      this.examForm.academicYearId = this.yearContext.preferredYear(this.years);
      if (!this.selectedExamId && this.examinations.length) this.selectedExamId = this.examinations[0].id;
      if (this.selectedExamId) await this.loadSchedules();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'The examination workspace could not be loaded. Check module access and academic setup.');
    } finally { this.loading = false; this.changes.markForCheck(); }
  }

  async createExam(): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try {
      const created = await firstValueFrom(this.api.post<Examination>('/examinations', this.examForm));
      this.selectedExamId = created.id;
      this.scheduleForm.examDate = created.startDate.slice(0, 10);
      this.showCreate = false;
      this.examForm.name = '';
      await this.loadWorkspace();
      this.view = 'schedule';
      this.success = 'Examination created with default grade thresholds.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The examination could not be created. Check the dates and academic year.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async createSchedule(): Promise<void> {
    if (!this.selectedExamId) return;
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.api.post(`/examinations/${this.selectedExamId}/schedules`, this.scheduleForm));
      await this.loadSchedules(); await this.loadWorkspace();
      this.success = 'Subject schedule added.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The schedule could not be added. Check the exam dates, section assignment, and available time.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async loadSchedules(): Promise<void> {
    if (!this.selectedExamId) { this.schedules = []; return; }
    try { this.schedules = await firstValueFrom(this.api.get<Schedule[]>(`/examinations/${this.selectedExamId}/schedules`)); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'Schedules could not be loaded.'); } finally {
      this.changes.markForCheck();
    }
  }

  async onExamChanged(): Promise<void> {
    this.activeSchedule = null; this.report = null;
    const exam = this.selectedExam;
    if (exam) this.scheduleForm.examDate = exam.startDate.slice(0, 10);
    await this.loadSchedules();
  }

  async openExam(exam: Examination, view: 'schedule' | 'reports'): Promise<void> {
    this.selectedExamId = exam.id; this.view = view;
    if (view === 'schedule') await this.loadSchedules();
    else { this.reportSectionId = ''; this.report = null; }
  }

  async setView(view: 'exams' | 'schedule' | 'reports'): Promise<void> { this.view = view; if (view === 'schedule') await this.loadSchedules(); }

  async openMarks(schedule: Schedule): Promise<void> {
    this.activeSchedule = schedule; this.marksLoading = true; this.error = '';
    try {
      const response = await firstValueFrom(this.api.get<{ students: ExamStudent[] }>(`/examinations/schedules/${schedule.id}/marks`));
      this.markStudents = response.students;
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The marks roster could not be loaded.'); this.markStudents = []; }
    finally { this.marksLoading = false; this.changes.markForCheck(); }
  }

  async saveMarks(): Promise<void> {
    if (!this.activeSchedule) return;
    this.saving = true; this.error = ''; this.success = '';
    const records = this.markStudents.filter((student) => student.status !== null).map((student) => ({ studentId: student.id, status: student.status, ...(student.status === 'SCORED' ? { marks: student.marks } : {}), note: student.note || undefined }));
    try {
      await firstValueFrom(this.api.post(`/examinations/schedules/${this.activeSchedule.id}/marks`, { records }));
      await this.openMarks(this.activeSchedule); await this.loadSchedules(); await this.loadWorkspace();
      this.success = 'Student results saved.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Marks could not be saved. Enter a valid score for each scored student.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async loadReports(): Promise<void> {
    if (!this.selectedExamId || !this.reportSectionId) return;
    this.reportLoading = true; this.error = '';
    const params = new HttpParams().set('sectionId', this.reportSectionId);
    try { this.report = await firstValueFrom(this.api.get<ReportData>(`/examinations/${this.selectedExamId}/report-cards`, { params })); }
    catch (error: unknown) { this.report = null; this.error = this.apiMessage(error, 'Report cards could not be loaded.'); }
    finally { this.reportLoading = false; this.changes.markForCheck(); }
  }

  async completeExam(): Promise<void> {
    if (!this.selectedExamId || !(await confirmAction(document.documentElement.lang.startsWith('hi') ? 'परीक्षा को अंतिम रूप दें? इसके बाद रिपोर्ट कार्ड में बदलाव नहीं कर सकेंगे।' : 'Finalize this examination? Report cards will become read-only.'))) return;
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.api.post(`/examinations/${this.selectedExamId}/complete`, {}));
      await this.loadWorkspace();
      this.success = 'Examination finalized. Report cards are now read-only.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The examination cannot be finalized until every active student has a result for each scheduled subject.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  openGrades(exam: Examination): void {
    this.gradeExam = exam;
    this.gradeDraft = exam.gradeBands.map((band) => `${band.grade},${band.minimumPercent}`).join('\n');
  }

  async saveGradeBands(): Promise<void> {
    if (!this.gradeExam) return;
    const bands = this.gradeDraft.split(/\r?\n/).filter((line) => line.trim()).map((line) => {
      const [grade, value] = line.split(',');
      return { grade: grade?.trim(), minimumPercent: Number(value) };
    });
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.api.put(`/examinations/${this.gradeExam.id}/grade-bands`, { bands }));
      this.gradeExam = null;
      await this.loadWorkspace();
      this.success = 'Grade thresholds updated.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Grade thresholds could not be saved. Use unique grades and percentages from 0 to 100.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async logout(): Promise<void> { await this.sessions.logout(); await this.router.navigateByUrl('/login'); }

  private apiMessage(error: unknown, fallback: string): string {
    if (typeof error === 'object' && error !== null && 'error' in error) {
      const body = (error as { error?: { message?: string | string[] } }).error;
      if (typeof body?.message === 'string') return body.message;
      if (Array.isArray(body?.message)) return body.message.join(' ');
    }
    return fallback;
  }
}

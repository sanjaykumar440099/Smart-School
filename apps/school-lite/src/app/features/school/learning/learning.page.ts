import {SchoolDashboardService} from '../services/school-dashboard.service';
import { canPerform } from '../../../core/navigation/sidebar.service';
import { ContentEditorComponent } from '../../../shared/content-editor/content-editor.component';
import { SchoolTextPipe, type ContentTranslation } from '../../../core/i18n/school-text.pipe';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { LearningService } from '../services/learning.service';
import { DatePickerComponent } from '../students/date-picker/date-picker.component';
import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

type TaskType = 'HOMEWORK' | 'ASSIGNMENT' | 'PROJECT' | 'READING';
type TaskStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED';
type SubmissionStatus = 'PENDING' | 'SUBMITTED' | 'LATE' | 'MISSING' | 'EXCUSED';
interface AcademicYear { id: string; name: string; startDate: string; endDate: string; isCurrent: boolean }
interface SchoolClass { id: string; name: string; sections: { id: string; name: string }[] }
interface Subject { id: string; code: string; name: string }
interface Task {
  translations?: ContentTranslation[];
  id: string; academicYearId: string; title: string; instructions: string; type: TaskType; dueDate: string;
  maximumScore: number | string | null; status: TaskStatus; academicYear: { id: string; name: string };
  section: { id: string; name: string; schoolClass: { name: string } }; subject: Subject;
  submissionCounts: Record<string, number>;
}
interface Material {
  translations?: ContentTranslation[];
  id: string; title: string; description: string | null; resourceUrl: string; createdAt: string;
  academicYear: { id: string; name: string }; section: { id: string; name: string; schoolClass: { name: string } };
  subject: Subject | null;
}
interface StudentSubmission {
  id: string; admissionNumber: string; firstName: string; middleName: string | null; lastName: string;
  status: SubmissionStatus; answerText: string | null; submittedAt: string | null; score: number | null; feedback: string; reviewedAt: string | null;
}

@Component({
  selector: 'app-learning-page',
  imports: [ContentEditorComponent, SchoolTextPipe, TranslatePipe, DatePipe, FormsModule, TitleCasePipe, DatePickerComponent],
  templateUrl: './learning.page.html',

  styleUrl: './learning.page.scss',
})
export class LearningPage implements OnInit {
  private readonly yearContext=inject(SchoolDashboardService);
  private readonly changes = inject(ChangeDetectorRef);
  readonly canWrite = canPerform('school:learning:manage');

  readonly language = inject(LanguageService);
  private readonly api = inject(LearningService);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  schoolName = 'School workspace';
  years: AcademicYear[] = [];
  classes: SchoolClass[] = [];
  subjects: Subject[] = [];
  tasks: Task[] = [];
  materials: Material[] = [];
  students: StudentSubmission[] = [];
  selectedTask: Task | null = null;
  view: 'tasks' | 'materials' | 'submissions' = 'tasks';
  loading = true;
  saving = false;
  rosterLoading = false;
  showTaskForm = false;
  showMaterialForm = false;
  error = '';
  success = '';
  taskForm = { titleHi: '', instructionsHi: '', title: '', academicYearId: '', sectionId: '', subjectId: '', instructions: '', dueDate: '', maximumScore: null as number | null, type: 'HOMEWORK' as TaskType };
  materialForm = { titleHi: '', descriptionHi: '', academicYearId: '', sectionId: '', subjectId: '', title: '', description: '', resourceUrl: '' };

  async ngOnInit(): Promise<void> { await this.loadWorkspace(); }

  get submissionSummary(): string {
    const counts = { PENDING: 0, SUBMITTED: 0, LATE: 0, MISSING: 0, EXCUSED: 0 };
    for (const student of this.students) counts[student.status] += 1;
    return `${counts.SUBMITTED} submitted · ${counts.LATE} late · ${counts.MISSING} missing · ${counts.PENDING} pending`;
  }

  setStudentStatus(student: StudentSubmission, status: SubmissionStatus): void {
    student.status = status;
    if (status !== 'SUBMITTED' && status !== 'LATE') student.score = null;
    if (status === 'PENDING') student.feedback = '';
  }

  async loadWorkspace(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      const [data, dashboard] = await Promise.all([
        firstValueFrom(this.api.get<{ academicYears: AcademicYear[]; classes: SchoolClass[]; subjects: Subject[]; tasks: Task[]; materials: Material[] }>('/learning')),
        firstValueFrom(this.api.get<{ school: { name: string } }>('/dashboard')),
      ]);
      this.schoolName = dashboard.school.name;
      this.years = data.academicYears; this.classes = data.classes; this.subjects = data.subjects;
      const currentYear = this.yearContext.preferredYear(this.years);
      this.tasks = data.tasks.filter(item=>item.academicYearId===currentYear); this.materials = data.materials.filter(item=>item.academicYear.id===currentYear);
      this.taskForm.academicYearId = currentYear; this.materialForm.academicYearId = currentYear;
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The homework and learning workspace could not be loaded. Check module access and academic setup.'); }
    finally { this.loading = false; this.changes.markForCheck(); }
  }

  async setView(view: 'tasks' | 'materials' | 'submissions'): Promise<void> { this.view = view; this.error = ''; }
  toggleCreate(): void {
    if (this.view === 'materials') this.showMaterialForm = !this.showMaterialForm;
    else { this.view = 'tasks'; this.showTaskForm = !this.showTaskForm; }
  }

  async createTask(): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.api.post('/learning/tasks', { ...this.taskForm, maximumScore: this.taskForm.maximumScore ?? undefined }));
      this.showTaskForm = false;
      this.taskForm.titleHi = ''; this.taskForm.instructionsHi = ''; this.taskForm.title = ''; this.taskForm.instructions = ''; this.taskForm.sectionId = ''; this.taskForm.subjectId = ''; this.taskForm.maximumScore = null;
      await this.loadWorkspace(); this.success = 'Task draft created. Publish it when it is ready for the class.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The task could not be created. Check the year, section, subject assignment, and due date.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async publishTask(task: Task): Promise<void> { await this.changeTaskStatus(task, 'publish'); }
  async closeTask(task: Task): Promise<void> { await this.changeTaskStatus(task, 'close'); }

  private async changeTaskStatus(task: Task, action: 'publish' | 'close'): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.api.post(`/learning/tasks/${task.id}/${action}`, {}));
      await this.loadWorkspace(); this.success = action === 'publish' ? 'Task published to its active section roster.' : 'Task closed. You can continue reviewing tracked submissions.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The task status could not be changed.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async openSubmissions(task: Task): Promise<void> {
    this.selectedTask = task; this.view = 'submissions'; this.rosterLoading = true; this.error = '';
    try {
      const response = await firstValueFrom(this.api.get<{ students: StudentSubmission[] }>(`/learning/tasks/${task.id}/submissions`));
      this.students = response.students;
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The task roster could not be loaded.'); this.students = []; }
    finally { this.rosterLoading = false; this.changes.markForCheck(); }
  }

  async saveSubmissions(): Promise<void> {
    if (!this.selectedTask) return;
    this.saving = true; this.error = ''; this.success = '';
    try {
      const records = this.students.map((student) => ({ studentId: student.id, status: student.status, ...(student.score !== null ? { score: student.score } : {}), ...(student.feedback.trim() ? { feedback: student.feedback.trim() } : {}) }));
      await firstValueFrom(this.api.put(`/learning/tasks/${this.selectedTask.id}/submissions`, { records }));
      await this.openSubmissions(this.selectedTask); await this.loadWorkspace(); this.success = 'Submission tracking and teacher feedback saved.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Submission tracking could not be saved. Check scores and feedback.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async createMaterial(): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    const input = { ...this.materialForm, subjectId: this.materialForm.subjectId || undefined };
    try {
      await firstValueFrom(this.api.post('/learning/materials', input));
      this.showMaterialForm = false; this.materialForm.sectionId = ''; this.materialForm.subjectId = ''; this.materialForm.titleHi = ''; this.materialForm.descriptionHi = ''; this.materialForm.title = ''; this.materialForm.description = ''; this.materialForm.resourceUrl = '';
      await this.loadWorkspace(); this.view = 'materials'; this.success = 'Learning resource shared with the selected section.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The learning resource could not be saved. Use a valid HTTPS URL and section.'); }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  async archiveMaterial(material: Material): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.api.post(`/learning/materials/${material.id}/archive`, {}));
      await this.loadWorkspace(); this.view = 'materials'; this.success = 'Learning resource archived.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The learning resource could not be archived.'); }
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

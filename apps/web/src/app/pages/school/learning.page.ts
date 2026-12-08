import { DatePipe, TitleCasePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

type TaskType = 'HOMEWORK' | 'ASSIGNMENT' | 'PROJECT' | 'READING';
type TaskStatus = 'DRAFT' | 'PUBLISHED' | 'CLOSED';
type SubmissionStatus = 'PENDING' | 'SUBMITTED' | 'LATE' | 'MISSING' | 'EXCUSED';
interface AcademicYear { id: string; name: string; startDate: string; endDate: string; isCurrent: boolean }
interface SchoolClass { id: string; name: string; sections: { id: string; name: string }[] }
interface Subject { id: string; code: string; name: string }
interface Task {
  id: string; academicYearId: string; title: string; instructions: string; type: TaskType; dueDate: string;
  maximumScore: number | string | null; status: TaskStatus; academicYear: { id: string; name: string };
  section: { id: string; name: string; schoolClass: { name: string } }; subject: Subject;
  submissionCounts: Record<string, number>;
}
interface Material {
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
  imports: [DatePipe, FormsModule, RouterLink, TitleCasePipe],
  template: `
    <div class="learning-workspace">
      <aside class="learning-sidebar">
        <a class="brand" routerLink="/school/dashboard"><span class="brand-mark">S</span><span><b>Smart School</b><small>ADMIN PORTAL</small></span></a>
        <div class="school-card"><span class="school-mark">{{ schoolName.charAt(0) || 'S' }}</span><span><b>{{ schoolName }}</b><small>School workspace</small></span></div>
        <p class="nav-heading">WORKSPACE</p>
        <nav aria-label="School navigation">
          <a routerLink="/school/dashboard">⌂ <span>Overview</span></a>
          <a routerLink="/school/students">♙ <span>Students</span></a>
          <a routerLink="/school/staff">♧ <span>Teachers &amp; staff</span></a>
          <a routerLink="/school/attendance">◷ <span>Attendance</span></a>
          <a routerLink="/school/fees">¤ <span>Fees</span></a>
          <a routerLink="/school/examinations">▧ <span>Examinations</span></a>
          <a class="selected" routerLink="/school/learning">✎ <span>Homework &amp; learning</span></a>
        </nav>
        <div class="sidebar-bottom"><div class="learning-tip"><span>✦</span><b>Keep learning on track</b><small>Share class resources, record submissions, and leave teacher feedback.</small></div><button class="signout" type="button" (click)="logout()"><span class="user-mark">SA</span><span><b>School administrator</b><small>Sign out of workspace</small></span><i>⋯</i></button></div>
      </aside>

      <main class="learning-main">
        <header class="topbar"><div>School workspace <span>/</span> <b>Homework &amp; learning</b></div><span>{{ schoolName }}</span></header>
        <section class="content">
          @if (error) { <div class="notice error" role="alert">{{ error }}<button type="button" aria-label="Dismiss" (click)="error = ''">×</button></div> }
          @if (success) { <div class="notice success" role="status">{{ success }}<button type="button" aria-label="Dismiss" (click)="success = ''">×</button></div> }
          <div class="heading"><div><p class="eyebrow">CLASSROOM &amp; CURRICULUM</p><h1>Homework &amp; learning</h1><p>Create class tasks, share resources, and track student submissions with feedback.</p></div><button class="primary" type="button" (click)="toggleCreate()">{{ view === 'materials' ? (showMaterialForm ? 'Close form' : '+ Add learning link') : (showTaskForm ? 'Close form' : '+ Create task') }}</button></div>
          <div class="tabs" role="tablist" aria-label="Homework and learning views"><button type="button" role="tab" [attr.aria-selected]="view === 'tasks'" [class.active]="view === 'tasks'" (click)="setView('tasks')">Tasks <span>{{ tasks.length }}</span></button><button type="button" role="tab" [attr.aria-selected]="view === 'materials'" [class.active]="view === 'materials'" (click)="setView('materials')">Learning materials <span>{{ materials.length }}</span></button><button type="button" role="tab" [attr.aria-selected]="view === 'submissions'" [class.active]="view === 'submissions'" (click)="setView('submissions')">Submission tracking</button></div>

          @if (view === 'tasks') {
            @if (showTaskForm) { <section class="card form-card"><div class="card-heading"><div><h2>Create a class task</h2><p>Save it as a draft, then publish it to create a submission tracker for the active section roster.</p></div></div><form class="task-form" (ngSubmit)="createTask()"><label>Title<input name="taskTitle" required minlength="2" maxlength="160" [(ngModel)]="taskForm.title" placeholder="Read chapter 4 and answer questions" /></label><label>Type<select name="taskType" [(ngModel)]="taskForm.type"><option value="HOMEWORK">Homework</option><option value="ASSIGNMENT">Assignment</option><option value="PROJECT">Project</option><option value="READING">Reading</option></select></label><label>Academic year<select name="taskYear" required [(ngModel)]="taskForm.academicYearId"><option value="">Select year</option>@for (year of years; track year.id) { <option [value]="year.id">{{ year.name }}</option> }</select></label><label>Class &amp; section<select name="taskSection" required [(ngModel)]="taskForm.sectionId"><option value="">Select section</option>@for (schoolClass of classes; track schoolClass.id) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label><label>Subject<select name="taskSubject" required [(ngModel)]="taskForm.subjectId"><option value="">Select subject</option>@for (subject of subjects; track subject.id) { <option [value]="subject.id">{{ subject.name }} · {{ subject.code }}</option> }</select></label><label>Due date<input name="taskDueDate" type="date" required [(ngModel)]="taskForm.dueDate" /></label><label>Maximum score <small>Optional</small><input name="taskMaximumScore" type="number" min="0.01" max="10000" step="0.01" [(ngModel)]="taskForm.maximumScore" /></label><label class="instructions">Instructions<textarea name="taskInstructions" required minlength="1" maxlength="10000" rows="3" [(ngModel)]="taskForm.instructions" placeholder="Explain what students should complete and how to submit their work."></textarea></label><button class="primary form-submit" type="submit" [disabled]="saving">{{ saving ? 'Saving…' : 'Save draft' }}</button></form></section> }

            <section class="card"><div class="card-heading"><div><h2>Class tasks</h2><p>Drafts can be published to build an active-roster tracker; closed tasks remain available for review.</p></div><span class="count-chip">{{ tasks.length }} total</span></div>
              @if (loading) { <div class="empty"><span class="spinner"></span><b>Loading learning workspace</b></div> }
              @else if (!tasks.length) { <div class="empty"><span class="empty-icon">✎</span><b>No tasks yet</b><small>Create a homework task, assignment, project, or reading activity for a class section.</small><button class="primary" type="button" (click)="showTaskForm = true">Create first task</button></div> }
              @else { <div class="task-list">@for (task of tasks; track task.id) { <article class="task-row"><div class="task-mark">{{ task.type === 'PROJECT' ? '◇' : task.type === 'READING' ? '▤' : '✎' }}</div><div class="task-details"><div class="task-title"><h3>{{ task.title }}</h3><span class="status-badge" [class]="'status-badge ' + task.status.toLowerCase()">{{ task.status | titlecase }}</span><span class="type-badge">{{ task.type | titlecase }}</span></div><p>{{ task.section.schoolClass.name }} · {{ task.section.name }} <span>·</span> {{ task.subject.name }} <span>·</span> {{ task.academicYear.name }}</p><small>Due {{ task.dueDate | date:'EEE, d MMM yyyy' }} @if (task.maximumScore !== null) { <span>·</span> {{ task.maximumScore }} points } <span>·</span> {{ task.submissionCounts['SUBMITTED'] || 0 }} submitted · {{ task.submissionCounts['LATE'] || 0 }} late · {{ task.submissionCounts['MISSING'] || 0 }} missing</small><div class="instructions-preview">{{ task.instructions }}</div></div><div class="task-actions">@if (task.status === 'DRAFT') { <button type="button" class="secondary" (click)="publishTask(task)">Publish</button> } @if (task.status === 'PUBLISHED') { <button type="button" class="secondary" (click)="closeTask(task)">Close task</button> }@if (task.status !== 'DRAFT') { <button type="button" class="primary small" (click)="openSubmissions(task)">Track &amp; feedback</button> }</div></article> }</div> }
            </section>
          }

          @if (view === 'materials') {
            @if (showMaterialForm) { <section class="card form-card"><div class="card-heading"><div><h2>Share a learning resource</h2><p>Add an HTTPS link to a reading, video, practice activity, or other class resource.</p></div></div><form class="material-form" (ngSubmit)="createMaterial()"><label>Resource title<input name="materialTitle" required minlength="2" maxlength="160" [(ngModel)]="materialForm.title" placeholder="Fractions practice video" /></label><label>Academic year<select name="materialYear" required [(ngModel)]="materialForm.academicYearId"><option value="">Select year</option>@for (year of years; track year.id) { <option [value]="year.id">{{ year.name }}</option> }</select></label><label>Class &amp; section<select name="materialSection" required [(ngModel)]="materialForm.sectionId"><option value="">Select section</option>@for (schoolClass of classes; track schoolClass.id) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label><label>Subject <small>Optional</small><select name="materialSubject" [(ngModel)]="materialForm.subjectId"><option value="">All subjects</option>@for (subject of subjects; track subject.id) { <option [value]="subject.id">{{ subject.name }} · {{ subject.code }}</option> }</select></label><label class="wide">HTTPS resource URL<input name="resourceUrl" type="url" required maxlength="2048" [(ngModel)]="materialForm.resourceUrl" placeholder="https://school-resource.example/lesson" /></label><label class="wide">Description <small>Optional</small><textarea name="materialDescription" maxlength="1000" rows="2" [(ngModel)]="materialForm.description" placeholder="What students will learn from this resource"></textarea></label><button class="primary form-submit" type="submit" [disabled]="saving">{{ saving ? 'Saving…' : 'Share resource' }}</button></form></section> }
            <section class="card"><div class="card-heading"><div><h2>Learning materials</h2><p>Resources are scoped to a school section and academic year.</p></div><span class="count-chip">{{ materials.length }} active</span></div>
              @if (loading) { <div class="empty"><span class="spinner"></span><b>Loading learning materials</b></div> }
              @else if (!materials.length) { <div class="empty"><span class="empty-icon">▤</span><b>No learning links yet</b><small>Share an HTTPS resource with a section to add useful study material.</small><button class="primary" type="button" (click)="showMaterialForm = true">Add first link</button></div> }
              @else { <div class="material-grid">@for (material of materials; track material.id) { <article class="material-card"><div class="material-icon">↗</div><div class="material-content"><span class="material-subject">{{ material.subject?.name || 'Class resource' }}</span><h3>{{ material.title }}</h3><p>{{ material.description || 'Shared learning resource' }}</p><small>{{ material.section.schoolClass.name }} · {{ material.section.name }} · {{ material.academicYear.name }}</small><a [href]="material.resourceUrl" target="_blank" rel="noopener noreferrer">Open resource ↗</a></div><button class="archive-button" type="button" (click)="archiveMaterial(material)" [disabled]="saving" [attr.aria-label]="'Archive ' + material.title" title="Archive resource">Archive</button></article> }</div> }
            </section>
          }

          @if (view === 'submissions') {
            @if (selectedTask) { <section class="card"><div class="card-heading submission-heading"><div><p class="eyebrow">{{ selectedTask.subject.name }} · {{ selectedTask.section.schoolClass.name }} {{ selectedTask.section.name }}</p><h2>{{ selectedTask.title }}</h2><p>Due {{ selectedTask.dueDate | date:'EEE, d MMM yyyy' }} · {{ selectedTask.status | titlecase }}</p></div><button type="button" class="secondary" (click)="view = 'tasks'">Back to tasks</button></div><div class="task-instructions">{{ selectedTask.instructions }}</div>
                <div class="tracking-note"><b>School-side submission tracker</b><span>Record the submission state and any score or feedback. Student self-submission and file upload will be available in the student portal phase.</span></div>
                @if (rosterLoading) { <div class="empty compact"><span class="spinner"></span><b>Loading active section roster</b></div> }
                @else { <div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>ADMISSION NO.</th><th>SUBMISSION</th><th>SCORE</th><th>TEACHER FEEDBACK</th></tr></thead><tbody>@if (!students.length) { <tr><td colspan="5"><div class="empty compact"><b>No active students in this section</b><small>Review the section's student enrollments in Student Management.</small></div></td></tr> } @else { @for (student of students; track student.id) { <tr><td><b>{{ student.firstName }} {{ student.middleName ? student.middleName + ' ' : '' }}{{ student.lastName }}</b><small>{{ student.submittedAt ? ('Updated ' + (student.submittedAt | date:'d MMM, h:mm a')) : 'No student submission time' }}</small></td><td><code>{{ student.admissionNumber }}</code></td><td><select [name]="'submission-status-' + student.id" [(ngModel)]="student.status" (ngModelChange)="setStudentStatus(student, $event)"><option value="PENDING">Pending</option><option value="SUBMITTED">Submitted</option><option value="LATE">Late</option><option value="MISSING">Missing</option><option value="EXCUSED">Excused</option></select></td><td><input class="score-input" [name]="'submission-score-' + student.id" type="number" min="0" [max]="selectedTask.maximumScore || 10000" step="0.01" [(ngModel)]="student.score" [disabled]="!selectedTask.maximumScore || (student.status !== 'SUBMITTED' &amp;&amp; student.status !== 'LATE')" [placeholder]="selectedTask.maximumScore ? '—' : 'No score'" /></td><td><textarea class="feedback-input" [name]="'submission-feedback-' + student.id" maxlength="3000" rows="2" [(ngModel)]="student.feedback" [disabled]="student.status === 'PENDING'" placeholder="Add feedback or next steps"></textarea></td></tr> } }</tbody></table></div><footer class="table-footer"><span>{{ submissionSummary }} · All changes are recorded in the school audit log.</span><button class="primary" type="button" (click)="saveSubmissions()" [disabled]="saving || !students.length">{{ saving ? 'Saving…' : 'Save tracker &amp; feedback' }}</button></footer> }
              </section> }
            @else { <section class="card"><div class="empty"><span class="empty-icon">✓</span><b>Select a published task to track submissions</b><small>Open a task from the Tasks tab to view the active student roster and save feedback.</small><button class="primary" type="button" (click)="view = 'tasks'">View tasks</button></div></section> }
          }
        </section>
      </main>
    </div>
  `,
})
export class LearningPage implements OnInit {
  private readonly http = inject(HttpClient);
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
  taskForm = { title: '', academicYearId: '', sectionId: '', subjectId: '', instructions: '', dueDate: '', maximumScore: null as number | null, type: 'HOMEWORK' as TaskType };
  materialForm = { academicYearId: '', sectionId: '', subjectId: '', title: '', description: '', resourceUrl: '' };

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
        firstValueFrom(this.http.get<{ academicYears: AcademicYear[]; classes: SchoolClass[]; subjects: Subject[]; tasks: Task[]; materials: Material[] }>('/api/v1/school/learning')),
        firstValueFrom(this.http.get<{ school: { name: string } }>('/api/v1/school/dashboard')),
      ]);
      this.schoolName = dashboard.school.name;
      this.years = data.academicYears; this.classes = data.classes; this.subjects = data.subjects;
      this.tasks = data.tasks; this.materials = data.materials;
      const currentYear = this.years.find((year) => year.isCurrent)?.id ?? this.years[0]?.id ?? '';
      this.taskForm.academicYearId = currentYear; this.materialForm.academicYearId = currentYear;
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The homework and learning workspace could not be loaded. Check module access and academic setup.'); }
    finally { this.loading = false; }
  }

  async setView(view: 'tasks' | 'materials' | 'submissions'): Promise<void> { this.view = view; this.error = ''; }
  toggleCreate(): void {
    if (this.view === 'materials') this.showMaterialForm = !this.showMaterialForm;
    else { this.view = 'tasks'; this.showTaskForm = !this.showTaskForm; }
  }

  async createTask(): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/learning/tasks', { ...this.taskForm, maximumScore: this.taskForm.maximumScore ?? undefined }));
      this.showTaskForm = false;
      this.taskForm.title = ''; this.taskForm.instructions = ''; this.taskForm.sectionId = ''; this.taskForm.subjectId = ''; this.taskForm.maximumScore = null;
      await this.loadWorkspace(); this.success = 'Task draft created. Publish it when it is ready for the class.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The task could not be created. Check the year, section, subject assignment, and due date.'); }
    finally { this.saving = false; }
  }

  async publishTask(task: Task): Promise<void> { await this.changeTaskStatus(task, 'publish'); }
  async closeTask(task: Task): Promise<void> { await this.changeTaskStatus(task, 'close'); }

  private async changeTaskStatus(task: Task, action: 'publish' | 'close'): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/learning/tasks/${task.id}/${action}`, {}));
      await this.loadWorkspace(); this.success = action === 'publish' ? 'Task published to its active section roster.' : 'Task closed. You can continue reviewing tracked submissions.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The task status could not be changed.'); }
    finally { this.saving = false; }
  }

  async openSubmissions(task: Task): Promise<void> {
    this.selectedTask = task; this.view = 'submissions'; this.rosterLoading = true; this.error = '';
    try {
      const response = await firstValueFrom(this.http.get<{ students: StudentSubmission[] }>(`/api/v1/school/learning/tasks/${task.id}/submissions`));
      this.students = response.students;
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The task roster could not be loaded.'); this.students = []; }
    finally { this.rosterLoading = false; }
  }

  async saveSubmissions(): Promise<void> {
    if (!this.selectedTask) return;
    this.saving = true; this.error = ''; this.success = '';
    try {
      const records = this.students.map((student) => ({ studentId: student.id, status: student.status, ...(student.score !== null ? { score: student.score } : {}), ...(student.feedback.trim() ? { feedback: student.feedback.trim() } : {}) }));
      await firstValueFrom(this.http.put(`/api/v1/school/learning/tasks/${this.selectedTask.id}/submissions`, { records }));
      await this.openSubmissions(this.selectedTask); await this.loadWorkspace(); this.success = 'Submission tracking and teacher feedback saved.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Submission tracking could not be saved. Check scores and feedback.'); }
    finally { this.saving = false; }
  }

  async createMaterial(): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    const input = { ...this.materialForm, subjectId: this.materialForm.subjectId || undefined };
    try {
      await firstValueFrom(this.http.post('/api/v1/school/learning/materials', input));
      this.showMaterialForm = false; this.materialForm.sectionId = ''; this.materialForm.subjectId = ''; this.materialForm.title = ''; this.materialForm.description = ''; this.materialForm.resourceUrl = '';
      await this.loadWorkspace(); this.view = 'materials'; this.success = 'Learning resource shared with the selected section.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The learning resource could not be saved. Use a valid HTTPS URL and section.'); }
    finally { this.saving = false; }
  }

  async archiveMaterial(material: Material): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/learning/materials/${material.id}/archive`, {}));
      await this.loadWorkspace(); this.view = 'materials'; this.success = 'Learning resource archived.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The learning resource could not be archived.'); }
    finally { this.saving = false; }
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

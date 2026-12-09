import { DatePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonBadge,
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { SessionService } from '../../../../web/src/app/core/auth/session.service';

type WorkTab = 'attendance' | 'homework' | 'exams';
type AttendanceStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
type SubmissionStatus = 'PENDING' | 'SUBMITTED' | 'LATE' | 'MISSING' | 'EXCUSED';
type MarkStatus = 'SCORED' | 'ABSENT' | 'EXCUSED';

interface TeachingAssignment {
  academicYearId: string;
  academicYear: { id: string; name: string; isCurrent: boolean };
  sectionId: string;
  section: { id: string; name: string; schoolClass: { name: string } };
  subjectId: string;
  subject: { id: string; code: string; name: string };
}

interface StudentRecord {
  id: string;
  admissionNumber: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  status?: AttendanceStatus | SubmissionStatus | MarkStatus | null;
  note?: string;
  marks?: number | null;
  score?: number | null;
  feedback?: string;
}

interface HomeworkTask {
  id: string;
  academicYearId: string;
  sectionId: string;
  subjectId: string;
  title: string;
  type: string;
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  dueDate: string;
  maximumScore: number | null;
  section: { name: string; schoolClass: { name: string } };
  subject: { name: string };
}

interface ExamSchedule {
  id: string;
  sectionId: string;
  subjectId: string;
  examDate: string;
  startTime: string;
  maximumMarks: number;
  examination: { name: string; academicYearId: string; academicYear: { name: string } };
  section: { name: string; schoolClass: { name: string } };
  subject: { name: string };
}

@Component({
  selector: 'teacher-mobile-page',
  imports: [
    DatePipe,
    FormsModule,
    IonBadge,
    IonButton,
    IonCard,
    IonCardContent,
    IonContent,
    IonHeader,
    IonLabel,
    IonSegment,
    IonSegmentButton,
    IonSpinner,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header class="mobile-header">
      <ion-toolbar>
        <ion-title>Smart School <small>Teacher</small></ion-title>
        <ion-button slot="end" fill="clear" (click)="logout()">Sign out</ion-button>
      </ion-toolbar>
    </ion-header>

    <ion-content [fullscreen]="true">
      <main class="teacher-shell">
        <section class="welcome-card">
          <div><p class="eyebrow">TEACHER WORKSPACE</p><h1>Hello{{ teacherName ? ', ' + teacherName : '' }}</h1><p>Take attendance, review homework, and enter exam marks for your classes.</p></div>
          <div class="welcome-icon" aria-hidden="true">✦</div>
        </section>

        @if (error) { <div class="notice error" role="alert">{{ error }}</div> }
        @if (success) { <div class="notice success" role="status">{{ success }}</div> }
        @if (loadingOverview) { <div class="loading"><ion-spinner name="crescent" /> Loading your assigned classes…</div> }
        @else if (!assignments.length) {
          <ion-card><ion-card-content><h2>No teaching assignments yet</h2><p>Ask your school administrator to assign your staff profile to a class section and subject.</p></ion-card-content></ion-card>
        }
        @else {
          <section class="class-card">
            <label for="class-select">Class and subject</label>
            <select id="class-select" [(ngModel)]="selectedAssignmentId" (ngModelChange)="onAssignmentChange()">
              @for (assignment of assignments; track assignment.academicYearId + assignment.sectionId + assignment.subjectId) {
                <option [value]="assignmentKey(assignment)">{{ assignment.section.schoolClass.name }} · {{ assignment.section.name }} — {{ assignment.subject.name }} ({{ assignment.academicYear.name }})</option>
              }
            </select>
          </section>

        <ion-segment [value]="activeTab" (ionChange)="setTab($event.detail.value)">
            <ion-segment-button value="attendance"><ion-label>Attendance</ion-label></ion-segment-button>
            <ion-segment-button value="homework"><ion-label>Homework</ion-label></ion-segment-button>
            <ion-segment-button value="exams"><ion-label>Exam marks</ion-label></ion-segment-button>
          </ion-segment>

          @if (activeTab === 'attendance') {
            <section class="work-card">
              <div class="section-heading"><div><p class="eyebrow">CLASS REGISTER</p><h2>Daily attendance</h2></div><ion-badge color="light">{{ attendanceStudents.length }} students</ion-badge></div>
              <div class="toolbar-row"><label class="date-field">Date<input type="date" [(ngModel)]="attendanceDate" /></label><ion-button fill="outline" (click)="loadAttendance()" [disabled]="busy">Load roster</ion-button></div>
              @if (attendanceStudents.length) {
                <div class="student-list">
                  @for (student of attendanceStudents; track student.id) {
                    <article class="student-row"><div class="student-avatar">{{ initials(student) }}</div><div class="student-name"><strong>{{ student.firstName }} {{ student.lastName }}</strong><small>{{ student.admissionNumber }}</small></div><select aria-label="Attendance status" [(ngModel)]="attendanceValues[student.id]"><option value="PRESENT">Present</option><option value="ABSENT">Absent</option><option value="LATE">Late</option><option value="EXCUSED">Excused</option></select></article>
                  }
                </div>
                <ion-button expand="block" (click)="saveAttendance()" [disabled]="busy">Save attendance</ion-button>
              } @else { <p class="empty-state">Choose a date and load the roster to begin.</p> }
            </section>
          }

          @if (activeTab === 'homework') {
            <section class="work-card">
              <div class="section-heading"><div><p class="eyebrow">CLASSWORK</p><h2>Homework</h2></div><ion-button size="small" (click)="showHomeworkForm = !showHomeworkForm">{{ showHomeworkForm ? 'Cancel' : 'New task' }}</ion-button></div>
              @if (showHomeworkForm) {
                <form class="task-form" (ngSubmit)="createHomework()">
                  <label>Title<input name="taskTitle" required minlength="2" maxlength="160" [(ngModel)]="homeworkForm.title" placeholder="e.g. Fractions practice" /></label>
                  <label>Instructions<textarea name="taskInstructions" required minlength="1" maxlength="10000" rows="3" [(ngModel)]="homeworkForm.instructions" placeholder="What should students complete?"></textarea></label>
                  <div class="two-fields"><label>Type<select name="taskType" [(ngModel)]="homeworkForm.type"><option value="HOMEWORK">Homework</option><option value="ASSIGNMENT">Assignment</option><option value="PROJECT">Project</option><option value="READING">Reading</option></select></label><label>Due date<input name="taskDueDate" type="date" required [(ngModel)]="homeworkForm.dueDate" /></label></div>
                  <label>Maximum score <span class="optional">(optional)</span><input name="taskMaximumScore" type="number" min="0.01" max="10000" step="0.01" [(ngModel)]="homeworkForm.maximumScore" placeholder="No score" /></label>
                  <ion-button type="submit" expand="block" [disabled]="busy">Create draft</ion-button>
                </form>
              }
              @if (homeworkTasks.length) {
                <div class="task-list">
                  @for (task of homeworkTasks; track task.id) {
                    <article class="task-card" [class.selected]="selectedTaskId === task.id">
                      <button class="task-summary" type="button" (click)="selectTask(task)"><span><strong>{{ task.title }}</strong><small>{{ task.subject.name }} · Due {{ task.dueDate | date:'d MMM y':'UTC' }}</small></span><ion-badge [color]="task.status === 'PUBLISHED' ? 'success' : 'medium'">{{ task.status }}</ion-badge></button>
                      @if (task.status === 'DRAFT') { <ion-button size="small" fill="outline" (click)="publishHomework(task)">Publish to class</ion-button> }
                    </article>
                  }
                </div>
              } @else if (!showHomeworkForm) { <p class="empty-state">No homework has been created for this class and subject.</p> }

              @if (selectedTaskId) {
                <div class="review-panel"><div class="section-heading"><div><p class="eyebrow">SUBMISSION REVIEW</p><h3>{{ selectedTaskTitle }}</h3></div><ion-button size="small" fill="clear" (click)="loadHomeworkReview(selectedTaskId)">Refresh</ion-button></div>
                  @if (reviewStudents.length) {
                    @for (student of reviewStudents; track student.id) {
                      <article class="review-row"><div class="student-name"><strong>{{ student.firstName }} {{ student.lastName }}</strong><small>{{ student.admissionNumber }}</small></div><select aria-label="Submission status" [(ngModel)]="submissionValues[student.id].status"><option value="PENDING">Pending</option><option value="SUBMITTED">Submitted</option><option value="LATE">Late</option><option value="MISSING">Missing</option><option value="EXCUSED">Excused</option></select>@if (submissionValues[student.id].status === 'SUBMITTED' || submissionValues[student.id].status === 'LATE') { <input aria-label="Score" type="number" min="0" [max]="selectedTaskMaximumScore || 10000" step="0.01" placeholder="Score" [(ngModel)]="submissionValues[student.id].score" /> }@if (submissionValues[student.id].status !== 'PENDING') { <input aria-label="Feedback" type="text" maxlength="3000" placeholder="Feedback" [(ngModel)]="submissionValues[student.id].feedback" /> }</article>
                    }
                    <ion-button expand="block" (click)="saveHomeworkReview()" [disabled]="busy">Save review</ion-button>
                  } @else { <p class="empty-state">Select a published task to view its class roster.</p> }
                </div>
              }
            </section>
          }

          @if (activeTab === 'exams') {
            <section class="work-card">
              <div class="section-heading"><div><p class="eyebrow">ASSESSMENT</p><h2>Exam marks</h2></div><ion-button fill="outline" size="small" (click)="loadExamSchedules()" [disabled]="busy">Refresh</ion-button></div>
              @if (examSchedules.length) {
                <div class="schedule-list">
                  @for (schedule of examSchedules; track schedule.id) {
                    <button type="button" class="schedule-card" [class.selected]="selectedScheduleId === schedule.id" (click)="selectSchedule(schedule)"><span class="schedule-date">{{ schedule.examDate | date:'d MMM':'UTC' }}</span><span><strong>{{ schedule.examination.name }} · {{ schedule.subject.name }}</strong><small>{{ schedule.section.schoolClass.name }} {{ schedule.section.name }} · Max {{ schedule.maximumMarks }} marks</small></span><span class="chevron">›</span></button>
                  }
                </div>
                @if (selectedScheduleId) {
                  <div class="review-panel"><div class="section-heading"><div><p class="eyebrow">MARK ENTRY</p><h3>{{ selectedScheduleTitle }}</h3></div><span class="muted">Out of {{ selectedScheduleMaximum }}</span></div>
                    @for (student of markStudents; track student.id) {
                      <article class="review-row mark-row"><div class="student-name"><strong>{{ student.firstName }} {{ student.lastName }}</strong><small>{{ student.admissionNumber }}</small></div><select aria-label="Exam result status" [(ngModel)]="markValues[student.id].status"><option value="SCORED">Scored</option><option value="ABSENT">Absent</option><option value="EXCUSED">Excused</option></select>@if (markValues[student.id].status === 'SCORED') { <input aria-label="Marks" type="number" min="0" [max]="selectedScheduleMaximum" step="0.01" placeholder="Marks" [(ngModel)]="markValues[student.id].marks" /> }</article>
                    }
                    @if (markStudents.length) { <ion-button expand="block" (click)="saveExamMarks()" [disabled]="busy">Save marks</ion-button> } @else { <p class="empty-state">This exam roster has no active students.</p> }
                  </div>
                }
              } @else { <p class="empty-state">No unfinished exam schedules match this class and subject.</p> }
            </section>
          }
        }
      </main>
    </ion-content>
  `,
  styles: [`
    :host { display:block; height:100%; }
    ion-toolbar { --background:#fff; --color:#1b2435; --border-color:#e9edf4; }
    ion-title { font-size:1rem; font-weight:800; } ion-title small { margin-left:.3rem; color:#168b87; font-size:.72rem; font-weight:700; }
    ion-content { --background:#f5f7fc; }
    .teacher-shell { width:min(100% - 1.25rem,52rem); margin:auto; padding:1rem 0 3rem; }
    .welcome-card { display:flex; align-items:center; justify-content:space-between; gap:1rem; margin:.25rem 0 1rem; padding:1.25rem; border-radius:1.1rem; color:#fff; background:linear-gradient(120deg,#304fc6,#3a5bdc 62%,#168b87); box-shadow:0 .8rem 2rem #354fb525; }
    .welcome-card .eyebrow { color:#d9e4ff; } .welcome-card h1 { margin:0; font-size:1.5rem; font-weight:850; } .welcome-card p:last-child { margin:.45rem 0 0; color:#e5eaff; font-size:.82rem; line-height:1.45; }
    .welcome-icon { display:grid; place-items:center; flex:none; width:3rem; height:3rem; border-radius:1rem; background:#ffffff20; font-size:1.5rem; }
    .eyebrow { margin:0 0 .3rem; color:#168b87; font-size:.65rem; font-weight:850; letter-spacing:.13em; }
    .class-card,.work-card { margin:0 0 .9rem; padding:1rem; border:1px solid #e6eaf2; border-radius:1rem; background:#fff; box-shadow:0 .5rem 1.5rem #12234308; }
    .class-card label,.task-form label,.date-field { display:grid; gap:.35rem; color:#66728a; font-size:.76rem; font-weight:750; }
    select,input,textarea { width:100%; min-height:2.6rem; padding:.55rem .65rem; border:1px solid #dfe4ee; border-radius:.65rem; background:#fff; color:#1b2435; font:inherit; font-size:.85rem; }
    .class-card select { margin-top:.45rem; }
    ion-segment { margin:.5rem 0 .85rem; border:1px solid #e6eaf2; border-radius:.85rem; background:#fff; }
    ion-segment-button { --indicator-color:#e9edff; --color-checked:#304fc6; min-height:2.8rem; font-size:.77rem; font-weight:750; }
    .section-heading { display:flex; align-items:center; justify-content:space-between; gap:.5rem; margin-bottom:.85rem; }
    .section-heading h2,.section-heading h3 { margin:0; color:#1b2435; font-size:1.1rem; font-weight:820; }
    .section-heading h3 { font-size:.98rem; }
    ion-badge { font-size:.67rem; }
    .toolbar-row { display:flex; align-items:end; gap:.65rem; margin-bottom:.65rem; }
    .date-field { flex:1; } .toolbar-row ion-button { margin:0; }
    .student-list,.task-list,.schedule-list { display:grid; gap:.5rem; margin:.65rem 0 1rem; }
    .student-row,.review-row { display:flex; align-items:center; gap:.6rem; padding:.55rem 0; border-bottom:1px solid #edf0f5; }
    .student-avatar { display:grid; place-items:center; flex:none; width:2.2rem; height:2.2rem; border-radius:50%; background:#edf1ff; color:#3a5bdc; font-size:.7rem; font-weight:850; }
    .student-name { display:grid; flex:1; min-width:5.8rem; gap:.1rem; }
    .student-name strong { color:#253149; font-size:.8rem; } .student-name small { color:#8791a4; font-size:.66rem; }
    .student-row select { width:auto; min-width:7rem; font-size:.75rem; }
    ion-button { --border-radius:.7rem; font-weight:750; }
    .empty-state { margin:.4rem 0; padding:1rem .3rem; color:#7d8798; font-size:.82rem; text-align:center; }
    .task-form { display:grid; gap:.7rem; margin:0 0 1rem; padding:.8rem; border-radius:.8rem; background:#f7f8fc; }
    .two-fields { display:grid; grid-template-columns:1fr 1fr; gap:.65rem; } .optional { color:#939cad; font-weight:500; }
    .task-card { padding:.6rem; border:1px solid #e8ebf2; border-radius:.75rem; } .task-card.selected { border-color:#b9c5ff; background:#f9faff; }
    .task-summary { display:flex; align-items:center; justify-content:space-between; gap:.5rem; width:100%; border:0; padding:0 0 .3rem; background:transparent; color:inherit; text-align:left; }
    .task-summary span:first-child { display:grid; gap:.25rem; } .task-summary strong { font-size:.8rem; } .task-summary small { color:#8791a4; font-size:.68rem; }
    .review-panel { margin-top:1.2rem; padding-top:1rem; border-top:1px solid #e9edf4; }
    .review-row { flex-wrap:wrap; } .review-row select { width:7.4rem; min-width:6.7rem; font-size:.72rem; } .review-row input { width:5.2rem; min-width:4.5rem; font-size:.72rem; }
    .mark-row { flex-wrap:nowrap; } .mark-row select { width:6.4rem; min-width:6rem; } .muted { color:#8791a4; font-size:.75rem; }
    .schedule-card { display:flex; align-items:center; gap:.7rem; width:100%; padding:.75rem; border:1px solid #e7eaf1; border-radius:.8rem; background:#fff; color:#1b2435; text-align:left; }
    .schedule-card.selected { border-color:#aab8ff; background:#f8f9ff; } .schedule-date { display:grid; place-items:center; flex:none; width:2.8rem; height:2.8rem; border-radius:.7rem; background:#edf1ff; color:#3a5bdc; font-size:.7rem; font-weight:850; }
    .schedule-card>span:nth-child(2) { display:grid; flex:1; gap:.2rem; } .schedule-card strong { font-size:.77rem; } .schedule-card small { color:#8791a4; font-size:.66rem; }
    .chevron { color:#8791a4; font-size:1.3rem; }
    .notice { margin:.7rem 0; padding:.75rem; border-radius:.7rem; font-size:.8rem; } .notice.error { background:#fff0ee; color:#98291f; } .notice.success { background:#eaf8f0; color:#176b42; }
    .loading { display:flex; align-items:center; justify-content:center; gap:.6rem; padding:2rem; color:#66728a; font-size:.85rem; }
    @media (max-width:390px) { .teacher-shell { width:min(100% - .8rem,52rem); } .class-card,.work-card { padding:.8rem; } .review-row { gap:.4rem; } .review-row select { width:6.6rem; min-width:6rem; } .mark-row select { width:5.8rem; min-width:5.4rem; } }
  `],
})
export class TeacherMobilePage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);

  teacherName = '';
  assignments: TeachingAssignment[] = [];
  selectedAssignmentId = '';
  activeTab: WorkTab = 'attendance';
  loadingOverview = true;
  busy = false;
  error = '';
  success = '';
  attendanceDate = this.localDate(new Date());
  attendanceStudents: StudentRecord[] = [];
  attendanceValues: Record<string, AttendanceStatus> = {};
  homeworkTasks: HomeworkTask[] = [];
  selectedTaskId = '';
  selectedTaskTitle = '';
  selectedTaskMaximumScore: number | null = null;
  reviewStudents: StudentRecord[] = [];
  submissionValues: Record<string, { status: SubmissionStatus; score: number | null; feedback: string }> = {};
  showHomeworkForm = false;
  homeworkForm = this.emptyHomeworkForm();
  examSchedules: ExamSchedule[] = [];
  selectedScheduleId = '';
  selectedScheduleTitle = '';
  selectedScheduleMaximum = 100;
  markStudents: StudentRecord[] = [];
  markValues: Record<string, { status: MarkStatus; marks: number | null }> = {};

  async ngOnInit(): Promise<void> {
    await this.loadOverview();
  }

  get selectedAssignment(): TeachingAssignment | undefined {
    return this.assignments.find((assignment) => this.assignmentKey(assignment) === this.selectedAssignmentId);
  }

  assignmentKey(assignment: TeachingAssignment): string {
    return `${assignment.academicYearId}:${assignment.sectionId}:${assignment.subjectId}`;
  }

  async onAssignmentChange(): Promise<void> {
    this.error = '';
    this.success = '';
    this.attendanceStudents = [];
    this.homeworkTasks = [];
    this.selectedTaskId = '';
    this.examSchedules = [];
    this.selectedScheduleId = '';
    if (this.activeTab === 'attendance') await this.loadAttendance();
    if (this.activeTab === 'homework') await this.loadHomework();
    if (this.activeTab === 'exams') await this.loadExamSchedules();
  }

  async setTab(value: string | number | undefined): Promise<void> {
    if (value !== 'attendance' && value !== 'homework' && value !== 'exams') return;
    this.activeTab = value;
    this.error = '';
    this.success = '';
    if (value === 'attendance' && !this.attendanceStudents.length) await this.loadAttendance();
    if (value === 'homework' && !this.homeworkTasks.length) await this.loadHomework();
    if (value === 'exams' && !this.examSchedules.length) await this.loadExamSchedules();
  }

  async loadOverview(): Promise<void> {
    this.loadingOverview = true;
    this.error = '';
    try {
      const result = await firstValueFrom(this.http.get<{ teacher: { firstName: string; lastName: string }; assignments: TeachingAssignment[] }>('/api/v1/school/teacher/overview'));
      this.teacherName = result.teacher.firstName;
      this.assignments = result.assignments;
      if (this.assignments.length) {
        const currentYearAssignment = this.assignments.find(({ academicYear }) => academicYear.isCurrent);
        this.selectedAssignmentId = this.assignmentKey(currentYearAssignment ?? this.assignments[0]!);
        await this.loadAttendance();
      }
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Your teacher profile could not be loaded. Ask the school office to check your account and assignments.';
    } finally {
      this.loadingOverview = false;
    }
  }

  async loadAttendance(): Promise<void> {
    const assignment = this.selectedAssignment;
    if (!assignment) return;
    this.busy = true;
    this.error = '';
    try {
      const params = new HttpParams().set('academicYearId', assignment.academicYearId).set('sectionId', assignment.sectionId).set('date', this.attendanceDate);
      const result = await firstValueFrom(this.http.get<{ students: StudentRecord[] }>('/api/v1/school/teacher/attendance/roster', { params }));
      this.attendanceStudents = result.students;
      this.attendanceValues = {};
      for (const student of result.students) this.attendanceValues[student.id] = (student.status as AttendanceStatus | null) ?? 'PRESENT';
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Attendance roster could not be loaded.';
    } finally {
      this.busy = false;
    }
  }

  async saveAttendance(): Promise<void> {
    const assignment = this.selectedAssignment;
    if (!assignment || !this.attendanceStudents.length) return;
    this.busy = true;
    this.error = '';
    this.success = '';
    try {
      const result = await firstValueFrom(this.http.post<{ recordsSaved: number }>('/api/v1/school/teacher/attendance', {
        academicYearId: assignment.academicYearId,
        sectionId: assignment.sectionId,
        date: this.attendanceDate,
        records: this.attendanceStudents.map(({ id }) => ({ studentId: id, status: this.attendanceValues[id] })),
      }));
      this.success = `Attendance saved for ${result.recordsSaved} students.`;
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Attendance could not be saved.';
    } finally {
      this.busy = false;
    }
  }

  async loadHomework(): Promise<void> {
    if (!this.selectedAssignment) return;
    this.busy = true;
    this.error = '';
    try {
      const result = await firstValueFrom(this.http.get<{ tasks: HomeworkTask[] }>('/api/v1/school/teacher/homework'));
      const assignment = this.selectedAssignment!;
      this.homeworkTasks = result.tasks.filter((task) => task.academicYearId === assignment.academicYearId && task.sectionId === assignment.sectionId && task.subjectId === assignment.subjectId);
      if (!this.homeworkTasks.some(({ id }) => id === this.selectedTaskId)) {
        this.selectedTaskId = '';
        this.reviewStudents = [];
      }
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Homework tasks could not be loaded.';
    } finally {
      this.busy = false;
    }
  }

  async createHomework(): Promise<void> {
    const assignment = this.selectedAssignment;
    if (!assignment) return;
    this.busy = true;
    this.error = '';
    this.success = '';
    try {
      const maximumScore = this.homeworkForm.maximumScore.trim();
      const result = await firstValueFrom(this.http.post<HomeworkTask>('/api/v1/school/teacher/homework', {
        academicYearId: assignment.academicYearId,
        sectionId: assignment.sectionId,
        subjectId: assignment.subjectId,
        title: this.homeworkForm.title.trim(),
        instructions: this.homeworkForm.instructions.trim(),
        type: this.homeworkForm.type,
        dueDate: this.homeworkForm.dueDate,
        ...(maximumScore ? { maximumScore: Number(maximumScore) } : {}),
      }));
      this.homeworkForm = this.emptyHomeworkForm();
      this.showHomeworkForm = false;
      this.success = 'Homework draft created. Publish it when it is ready for students.';
      await this.loadHomework();
      await this.selectTask(result);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Homework could not be created.';
    } finally {
      this.busy = false;
    }
  }

  async publishHomework(task: HomeworkTask): Promise<void> {
    this.busy = true;
    this.error = '';
    this.success = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/teacher/homework/${task.id}/publish`, {}));
      this.success = 'Homework published to the active class roster.';
      await this.loadHomework();
      await this.selectTask({ ...task, status: 'PUBLISHED' });
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Homework could not be published.';
    } finally {
      this.busy = false;
    }
  }

  async selectTask(task: HomeworkTask): Promise<void> {
    this.selectedTaskId = task.id;
    this.selectedTaskTitle = task.title;
    this.selectedTaskMaximumScore = task.maximumScore;
    this.reviewStudents = [];
    if (task.status === 'PUBLISHED') await this.loadHomeworkReview(task.id);
  }

  async loadHomeworkReview(taskId: string): Promise<void> {
    this.busy = true;
    this.error = '';
    try {
      const result = await firstValueFrom(this.http.get<{ task: { title: string; maximumScore: number | null }; students: StudentRecord[] }>(`/api/v1/school/teacher/homework/${taskId}/submissions`));
      this.reviewStudents = result.students;
      this.selectedTaskTitle = result.task.title;
      this.selectedTaskMaximumScore = result.task.maximumScore;
      this.submissionValues = Object.fromEntries(result.students.map((student) => [student.id, {
        status: (student.status as SubmissionStatus | undefined) ?? 'PENDING',
        score: student.score ?? null,
        feedback: student.feedback ?? '',
      }]));
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The class submission roster could not be loaded.';
    } finally {
      this.busy = false;
    }
  }

  async saveHomeworkReview(): Promise<void> {
    if (!this.selectedTaskId || !this.reviewStudents.length) return;
    this.busy = true;
    this.error = '';
    this.success = '';
    try {
      const records = this.reviewStudents.map(({ id }) => {
        const value = this.submissionValues[id]!;
        const score = value.score === null || value.score === undefined ? undefined : Number(value.score);
        const canScore = value.status === 'SUBMITTED' || value.status === 'LATE';
        return {
          studentId: id,
          status: value.status,
          ...(canScore && score !== undefined && !Number.isNaN(score) ? { score } : {}),
          ...(value.status !== 'PENDING' && value.feedback.trim() ? { feedback: value.feedback.trim() } : {}),
        };
      });
      await firstValueFrom(this.http.put(`/api/v1/school/teacher/homework/${this.selectedTaskId}/submissions`, { records }));
      this.success = 'Homework review saved.';
      await this.loadHomeworkReview(this.selectedTaskId);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Homework review could not be saved.';
    } finally {
      this.busy = false;
    }
  }

  async loadExamSchedules(): Promise<void> {
    if (!this.selectedAssignment) return;
    this.busy = true;
    this.error = '';
    try {
      const result = await firstValueFrom(this.http.get<{ schedules: ExamSchedule[] }>('/api/v1/school/teacher/exams'));
      const assignment = this.selectedAssignment!;
      this.examSchedules = result.schedules.filter((schedule) => schedule.examination.academicYearId === assignment.academicYearId && schedule.sectionId === assignment.sectionId && schedule.subjectId === assignment.subjectId);
      if (!this.examSchedules.some(({ id }) => id === this.selectedScheduleId)) {
        this.selectedScheduleId = '';
        this.markStudents = [];
      }
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Exam schedules could not be loaded.';
    } finally {
      this.busy = false;
    }
  }

  async selectSchedule(schedule: ExamSchedule): Promise<void> {
    this.selectedScheduleId = schedule.id;
    this.selectedScheduleTitle = `${schedule.examination.name} · ${schedule.subject.name}`;
    this.selectedScheduleMaximum = schedule.maximumMarks;
    await this.loadExamRoster(schedule.id);
  }

  async loadExamRoster(scheduleId: string): Promise<void> {
    this.busy = true;
    this.error = '';
    try {
      const result = await firstValueFrom(this.http.get<{ schedule: { examination: { name: string }; subject: { name: string }; maximumMarks: number }; students: StudentRecord[] }>(`/api/v1/school/teacher/exams/${scheduleId}/marks`));
      this.markStudents = result.students;
      this.selectedScheduleTitle = `${result.schedule.examination.name} · ${result.schedule.subject.name}`;
      this.selectedScheduleMaximum = Number(result.schedule.maximumMarks);
      this.markValues = Object.fromEntries(result.students.map((student) => [student.id, {
        status: (student.status as MarkStatus | undefined) ?? 'SCORED',
        marks: student.marks ?? null,
      }]));
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Exam marks roster could not be loaded.';
    } finally {
      this.busy = false;
    }
  }

  async saveExamMarks(): Promise<void> {
    if (!this.selectedScheduleId || !this.markStudents.length) return;
    const invalidScore = this.markStudents.find(({ id }) => {
      const row = this.markValues[id]!;
      return row.status === 'SCORED' && (row.marks === null || row.marks === undefined || Number.isNaN(Number(row.marks)) || Number(row.marks) > this.selectedScheduleMaximum || Number(row.marks) < 0);
    });
    if (invalidScore) {
      this.error = `Enter a score from 0 to ${this.selectedScheduleMaximum} for every scored student.`;
      return;
    }
    this.busy = true;
    this.error = '';
    this.success = '';
    try {
      const records = this.markStudents.map(({ id }) => {
        const row = this.markValues[id]!;
        return { studentId: id, status: row.status, ...(row.status === 'SCORED' ? { marks: Number(row.marks) } : {}) };
      });
      const result = await firstValueFrom(this.http.post<{ recordsSaved: number }>(`/api/v1/school/teacher/exams/${this.selectedScheduleId}/marks`, { records }));
      this.success = `Marks saved for ${result.recordsSaved} students.`;
      await this.loadExamRoster(this.selectedScheduleId);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Exam marks could not be saved.';
    } finally {
      this.busy = false;
    }
  }

  initials(student: StudentRecord): string {
    return `${student.firstName.slice(0, 1)}${student.lastName.slice(0, 1)}`.toUpperCase();
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }

  private emptyHomeworkForm() {
    return { title: '', instructions: '', type: 'HOMEWORK', dueDate: this.localDate(new Date(Date.now() + 7 * 86_400_000)), maximumScore: '' };
  }

  private localDate(date: Date): string {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }

  private apiMessage(error: unknown): string | null {
    if (typeof error !== 'object' || error === null || !('error' in error)) return null;
    const body = error.error;
    return typeof body === 'object' && body !== null && 'message' in body
      ? Array.isArray(body.message) ? body.message.join(' ') : typeof body.message === 'string' ? body.message : null
      : null;
  }
}

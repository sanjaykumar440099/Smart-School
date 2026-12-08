import { DatePipe, DecimalPipe, TitleCasePipe } from '@angular/common';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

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
  imports: [DatePipe, DecimalPipe, FormsModule, RouterLink, TitleCasePipe],
  template: `
    <div class="workspace">
      <aside class="sidebar">
        <a class="brand" routerLink="/school/dashboard"><span class="brand-mark">S</span><span><b>Smart School</b><small>ADMIN PORTAL</small></span></a>
        <div class="school-chip"><span class="school-icon">S</span><span><b>{{ schoolName }}</b><small>School workspace</small></span></div>
        <p class="nav-label">WORKSPACE</p>
        <nav aria-label="School navigation">
          <a routerLink="/school/dashboard">⌂ <span>Overview</span></a>
          <a routerLink="/school/students">♙ <span>Students</span></a>
          <a routerLink="/school/staff">♧ <span>Teachers &amp; staff</span></a>
          <a routerLink="/school/attendance">◷ <span>Attendance</span></a>
          <a routerLink="/school/fees">¤ <span>Fees</span></a>
          <a class="selected" routerLink="/school/examinations">▧ <span>Examinations</span></a>
          <a routerLink="/school/learning">✎ <span>Homework &amp; learning</span></a>
        </nav>
        <div class="sidebar-bottom"><div class="side-tip"><span>✦</span><b>Results with context</b><small>Schedule exams, record marks, and review each section’s progress.</small></div><button type="button" class="signout" (click)="logout()"><span class="avatar">SA</span><span><b>School administrator</b><small>Sign out of workspace</small></span><i>⋯</i></button></div>
      </aside>

      <main class="main">
        <header class="topbar"><div>School workspace <span>/</span> <b>Examinations</b></div><span>{{ schoolName }}</span></header>
        <section class="content">
          @if (error) { <div class="notice error" role="alert">{{ error }}<button type="button" aria-label="Dismiss" (click)="error = ''">×</button></div> }
          @if (success) { <div class="notice success" role="status">{{ success }}<button type="button" aria-label="Dismiss" (click)="success = ''">×</button></div> }
          <div class="heading"><div><p class="eyebrow">ACADEMIC RECORDS</p><h1>Examinations</h1><p>Set exam periods, schedule subjects, record student marks, and prepare section report cards.</p></div><button class="primary" type="button" (click)="showCreate = !showCreate">{{ showCreate ? 'Close form' : '+ New examination' }}</button></div>

          @if (showCreate) { <section class="card create-card"><div class="card-title"><div><h2>Create an examination</h2><p>Default grade thresholds are added automatically and can be changed before finalizing results.</p></div></div><form class="form-grid" (ngSubmit)="createExam()"><label>Examination name<input name="examName" required minlength="2" maxlength="120" [(ngModel)]="examForm.name" placeholder="Term 1 examination" /></label><label>Academic year<select name="examYear" required [(ngModel)]="examForm.academicYearId"><option value="">Select year</option>@for (year of years; track year.id) { <option [value]="year.id">{{ year.name }}</option> }</select></label><label>Type<select name="examType" [(ngModel)]="examForm.type"><option value="UNIT_TEST">Unit test</option><option value="MID_TERM">Mid-term</option><option value="FINAL">Final</option><option value="PRACTICAL">Practical</option><option value="OTHER">Other</option></select></label><label>Starts<input name="examStart" type="date" required [(ngModel)]="examForm.startDate" /></label><label>Ends<input name="examEnd" type="date" required [(ngModel)]="examForm.endDate" /></label><button class="primary form-submit" type="submit" [disabled]="saving">{{ saving ? 'Creating…' : 'Create examination' }}</button></form></section> }

          <div class="tabs" role="tablist" aria-label="Examination workspace"><button role="tab" type="button" [attr.aria-selected]="view === 'exams'" [class.active]="view === 'exams'" (click)="setView('exams')">Examinations <span>{{ examinations.length }}</span></button><button role="tab" type="button" [attr.aria-selected]="view === 'schedule'" [class.active]="view === 'schedule'" (click)="setView('schedule')">Schedule &amp; marks</button><button role="tab" type="button" [attr.aria-selected]="view === 'reports'" [class.active]="view === 'reports'" (click)="setView('reports')">Report cards</button></div>

          @if (view === 'exams') {
            <section class="card"><div class="card-title"><div><h2>Examination calendar</h2><p>Each exam belongs to an academic year and keeps its own schedules, marks, and grade bands.</p></div><span class="count-pill">{{ examinations.length }} total</span></div>
              @if (loading) { <div class="empty"><span class="spinner"></span><b>Loading examination workspace</b></div> }
              @else if (!examinations.length) { <div class="empty"><span class="empty-symbol">▧</span><b>No examinations yet</b><small>Create the first examination to start building a schedule and recording results.</small><button class="primary" type="button" (click)="showCreate = true">Create examination</button></div> }
              @else { <div class="exam-list">@for (exam of examinations; track exam.id) { <article class="exam-row" [class.chosen]="exam.id === selectedExamId"><div class="exam-icon">▧</div><div class="exam-details"><div class="exam-name"><h3>{{ exam.name }}</h3><span class="status" [class]="'status ' + exam.status.toLowerCase()">{{ exam.status | titlecase }}</span></div><p>{{ exam.academicYear.name }} <span>·</span> {{ exam.type | titlecase }} <span>·</span> {{ exam.startDate | date:'d MMM' }} – {{ exam.endDate | date:'d MMM yyyy' }}</p><small>{{ exam._count.schedules }} subject schedule{{ exam._count.schedules === 1 ? '' : 's' }} <span>·</span> {{ exam.gradeBands.length }} grade bands</small></div><div class="exam-actions"><button type="button" class="secondary" (click)="openExam(exam, 'schedule')">Schedule &amp; marks</button><button type="button" class="secondary" (click)="openExam(exam, 'reports')">Results</button><button type="button" class="icon-button" title="Edit grade bands" (click)="openGrades(exam)" [disabled]="exam.status === 'COMPLETED'">Grade bands</button></div></article> }</div> }
            </section>
            @if (gradeExam) { <section class="card grade-card"><div class="card-title"><div><h2>Grade thresholds · {{ gradeExam.name }}</h2><p>A student receives the highest grade whose minimum percentage is met. Include a 0% band.</p></div><button class="text-button" type="button" (click)="gradeExam = null">Close</button></div><form (ngSubmit)="saveGradeBands()"><textarea aria-label="Grade thresholds" name="gradeBands" rows="7" [(ngModel)]="gradeDraft" placeholder="A+,90&#10;A,80&#10;B,70&#10;C,60&#10;D,50&#10;F,0"></textarea><small>One grade per line: grade,minimum percent</small><button class="primary" type="submit" [disabled]="saving">Save thresholds</button></form></section> }
          }

          @if (view === 'schedule') {
            <section class="card"><div class="card-title"><div><h2>Schedule and marks</h2><p>Choose an examination to add subject sessions or enter marks against its active roster.</p></div><label class="exam-picker">Examination<select name="scheduleExam" [(ngModel)]="selectedExamId" (ngModelChange)="onExamChanged()"><option value="">Select examination</option>@for (exam of examinations; track exam.id) { <option [value]="exam.id">{{ exam.name }} · {{ exam.academicYear.name }}</option> }</select></label></div>
              @if (selectedExam) {
                <div class="selected-summary"><span><b>{{ selectedExam.name }}</b><small>{{ selectedExam.academicYear.name }} · {{ selectedExam.status | titlecase }}</small></span><button type="button" class="secondary" (click)="completeExam()" [disabled]="saving || selectedExam.status === 'COMPLETED'">{{ selectedExam.status === 'COMPLETED' ? 'Results finalized' : 'Finalize results' }}</button></div>
                <div class="subheading"><div><h3>Add subject schedule</h3><p>Overlapping section sessions and unassigned subjects are rejected.</p></div></div>
                @if (selectedExam.status !== 'COMPLETED') { <form class="form-grid schedule-form" (ngSubmit)="createSchedule()"><label>Class &amp; section<select name="scheduleSection" required [(ngModel)]="scheduleForm.sectionId"><option value="">Select section</option>@for (schoolClass of classes; track schoolClass.id) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label><label>Subject<select name="scheduleSubject" required [(ngModel)]="scheduleForm.subjectId"><option value="">Select subject</option>@for (subject of subjects; track subject.id) { <option [value]="subject.id">{{ subject.name }} ({{ subject.code }})</option> }</select></label><label>Date<input name="scheduleDate" type="date" required [(ngModel)]="scheduleForm.examDate" /></label><label>Start time<input name="scheduleTime" type="time" required [(ngModel)]="scheduleForm.startTime" /></label><label>Duration (minutes)<input name="duration" type="number" min="15" max="480" required [(ngModel)]="scheduleForm.durationMinutes" /></label><label>Maximum marks<input name="maximumMarks" type="number" min="1" step="0.01" required [(ngModel)]="scheduleForm.maximumMarks" /></label><label>Passing marks<input name="passingMarks" type="number" min="0" step="0.01" required [(ngModel)]="scheduleForm.passingMarks" /></label><button class="primary form-submit" type="submit" [disabled]="saving">{{ saving ? 'Saving…' : 'Add to schedule' }}</button></form> } @else { <div class="draft-note">This examination is finalized. Schedules, marks, and grade thresholds are read-only.</div> }
                <div class="subheading schedule-heading"><div><h3>Scheduled subjects</h3><p>{{ schedules.length }} session{{ schedules.length === 1 ? '' : 's' }} in this examination</p></div></div>
                <div class="table-wrap"><table><thead><tr><th>DATE &amp; TIME</th><th>CLASS / SECTION</th><th>SUBJECT</th><th>MARKS</th><th>ROSTER</th><th></th></tr></thead><tbody>@if (!schedules.length) { <tr><td colspan="6"><div class="empty compact"><b>No sessions scheduled</b><small>Add a section and subject above to start the schedule.</small></div></td></tr> } @else { @for (schedule of schedules; track schedule.id) { <tr><td><b>{{ schedule.examDate | date:'EEE, d MMM yyyy' }}</b><small>{{ schedule.startTime }} · {{ schedule.durationMinutes }} min</small></td><td>{{ schedule.section.schoolClass.name }} · {{ schedule.section.name }}</td><td><b>{{ schedule.subject.name }}</b><small>{{ schedule.subject.code }}</small></td><td>{{ schedule.passingMarks }} / {{ schedule.maximumMarks }}</td><td>{{ schedule._count?.marks ?? 0 }} entered</td><td><button class="small-primary" type="button" (click)="openMarks(schedule)" [disabled]="selectedExam.status === 'COMPLETED'">{{ selectedExam.status === 'COMPLETED' ? 'Finalized' : 'Enter marks' }}</button></td></tr> } }</tbody></table></div>
              } @else { <div class="empty"><span class="empty-symbol">↗</span><b>Select an examination</b><small>Choose an examination above or create one from the Examinations tab.</small></div> }
            </section>
            @if (activeSchedule) { <section class="card marks-card"><div class="card-title"><div><h2>Marks entry</h2><p>{{ activeSchedule.subject.name }} · {{ activeSchedule.section.schoolClass.name }} {{ activeSchedule.section.name }} · Max {{ activeSchedule.maximumMarks }}</p></div><button class="text-button" type="button" (click)="activeSchedule = null">Close</button></div>
              @if (marksLoading) { <div class="empty compact"><span class="spinner"></span><b>Loading active student roster</b></div> }
              @else { <div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>ADMISSION NO.</th><th>RESULT STATUS</th><th>MARKS</th><th>NOTE</th></tr></thead><tbody>@if (!markStudents.length) { <tr><td colspan="5"><div class="empty compact"><b>No active students are enrolled in this section</b><small>Check Student Management enrollments for the selected academic year.</small></div></td></tr> } @else { @for (student of markStudents; track student.id) { <tr><td><b>{{ student.firstName }} {{ student.middleName ? student.middleName + ' ' : '' }}{{ student.lastName }}</b></td><td><code>{{ student.admissionNumber }}</code></td><td><select [name]="'mark-status-' + student.id" [(ngModel)]="student.status"><option [ngValue]="null">Not entered</option><option value="SCORED">Scored</option><option value="ABSENT">Absent</option><option value="EXCUSED">Excused</option></select></td><td><input class="mark-input" [name]="'mark-value-' + student.id" type="number" min="0" [max]="activeSchedule.maximumMarks" step="0.01" [(ngModel)]="student.marks" [disabled]="student.status !== 'SCORED'" /></td><td><input class="note-input" [name]="'mark-note-' + student.id" maxlength="300" placeholder="Optional note" [(ngModel)]="student.note" /></td></tr> } }</tbody></table></div><footer class="table-footer"><span>{{ markCount }} of {{ markStudents.length }} results entered. Unmarked students prevent finalization.</span><button class="primary" type="button" (click)="saveMarks()" [disabled]="saving || !markCount">{{ saving ? 'Saving…' : 'Save marks' }}</button></footer> }
            </section> }
          }

          @if (view === 'reports') {
            <section class="card"><div class="card-title"><div><h2>Section report cards</h2><p>Review student totals, grades, pass status, and subject performance.</p></div><div class="report-selectors"><label>Examination<select name="reportExam" [(ngModel)]="selectedExamId" (ngModelChange)="onExamChanged()"><option value="">Select examination</option>@for (exam of examinations; track exam.id) { <option [value]="exam.id">{{ exam.name }}</option> }</select></label><label>Section<select name="reportSection" [(ngModel)]="reportSectionId"><option value="">Select section</option>@for (schoolClass of classes; track schoolClass.id) { @for (section of schoolClass.sections; track section.id) { <option [value]="section.id">{{ schoolClass.name }} · {{ section.name }}</option> } }</select></label><button class="primary" type="button" (click)="loadReports()" [disabled]="reportLoading || !selectedExamId || !reportSectionId">{{ reportLoading ? 'Loading…' : 'View results' }}</button></div></div>
              @if (report) { <div class="report-stats"><article><small>Students</small><b>{{ report.summary.students }}</b></article><article><small>Average</small><b>{{ report.summary.averagePercentage === null ? '—' : (report.summary.averagePercentage | number:'1.0-2') + '%' }}</b></article><article><small>Passed</small><b>{{ report.summary.passed }}</b></article><article><small>Needs completion</small><b>{{ report.summary.incomplete }}</b></article></div>
                <div class="subheading"><div><h3>Subject performance</h3><p>Class-level averages from entered scores; excused marks are excluded.</p></div></div><div class="subject-metrics">@for (subject of report.subjectPerformance; track subject.subject.id) { <article><b>{{ subject.subject.name }}</b><small>{{ subject.studentsMarked }} marked · Avg {{ subject.averageMarks === null ? '—' : (subject.averageMarks | number:'1.0-2') }} / {{ subject.maximumMarks }}</small><span>High {{ subject.highestMarks ?? '—' }} · Low {{ subject.lowestMarks ?? '—' }}</span></article> } @if (!report.subjectPerformance.length) { <p class="muted">No scheduled subjects for this section.</p> }</div>
                <div class="subheading"><div><h3>Student report cards</h3><p>{{ report.summary.complete }} complete · {{ report.summary.incomplete }} awaiting marks</p></div></div><div class="table-wrap"><table><thead><tr><th>STUDENT</th><th>SUBJECT RESULTS</th><th>TOTAL</th><th>PERCENT</th><th>GRADE</th><th>RESULT</th></tr></thead><tbody>@if (!report.students.length) { <tr><td colspan="6"><div class="empty compact"><b>No active students in this section</b></div></td></tr> } @else { @for (student of report.students; track student.id) { <tr><td><b>{{ student.firstName }} {{ student.lastName }}</b><small>{{ student.admissionNumber }}</small></td><td><div class="result-chips">@for (result of student.results; track result.subject.id) { <span [class.missing]="result.status === null" [title]="result.subject.name + ': ' + (result.status || 'marks pending')">{{ result.subject.code }} {{ result.status === 'ABSENT' ? 'AB' : result.status === 'EXCUSED' ? 'EX' : result.marks ?? '—' }}</span> }</div></td><td>{{ student.complete ? student.totalMarks + ' / ' + student.maximumMarks : 'Pending' }}</td><td>{{ student.percentage === null ? '—' : (student.percentage | number:'1.0-2') + '%' }}</td><td><span class="grade-pill">{{ student.grade || '—' }}</span></td><td><span class="result-status" [class.pass]="student.passed === true" [class.fail]="student.passed === false">{{ !student.complete ? 'Incomplete' : student.passed ? 'Pass' : 'Needs support' }}</span></td></tr> } }</tbody></table></div>
                @if (selectedExam?.status !== 'COMPLETED') { <div class="draft-note">These results are provisional until all active students have a recorded score, absence, or excused status and the examination is finalized.</div> }
              } @else if (!reportLoading) { <div class="empty"><span class="empty-symbol">▤</span><b>Choose an examination and section</b><small>Report cards and performance summaries appear here once selected.</small></div> }
            </section>
          }
        </section>
      </main>
    </div>
  `,

})
export class ExaminationsPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly sessions = inject(SessionService);
  schoolName = 'School workspace';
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
      const [data, dashboard] = await Promise.all([
        firstValueFrom(this.http.get<{ academicYears: AcademicYear[]; classes: SchoolClass[]; subjects: Subject[]; examinations: Examination[] }>('/api/v1/school/examinations')),
        firstValueFrom(this.http.get<{ school: { name: string } }>('/api/v1/school/dashboard')),
      ]);
      this.schoolName = dashboard.school.name;
      this.years = data.academicYears;
      this.classes = data.classes;
      this.subjects = data.subjects;
      this.examinations = data.examinations;
      this.examForm.academicYearId = this.years.find((year) => year.isCurrent)?.id ?? this.years[0]?.id ?? '';
      if (!this.selectedExamId && this.examinations.length) this.selectedExamId = this.examinations[0].id;
      if (this.selectedExamId) await this.loadSchedules();
    } catch (error: unknown) {
      this.error = this.apiMessage(error, 'The examination workspace could not be loaded. Check module access and academic setup.');
    } finally { this.loading = false; }
  }

  async createExam(): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try {
      const created = await firstValueFrom(this.http.post<Examination>('/api/v1/school/examinations', this.examForm));
      this.selectedExamId = created.id;
      this.scheduleForm.examDate = created.startDate.slice(0, 10);
      this.showCreate = false;
      this.examForm.name = '';
      await this.loadWorkspace();
      this.view = 'schedule';
      this.success = 'Examination created with default grade thresholds.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The examination could not be created. Check the dates and academic year.'); }
    finally { this.saving = false; }
  }

  async createSchedule(): Promise<void> {
    if (!this.selectedExamId) return;
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/examinations/${this.selectedExamId}/schedules`, this.scheduleForm));
      await this.loadSchedules(); await this.loadWorkspace();
      this.success = 'Subject schedule added.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The schedule could not be added. Check the exam dates, section assignment, and available time.'); }
    finally { this.saving = false; }
  }

  async loadSchedules(): Promise<void> {
    if (!this.selectedExamId) { this.schedules = []; return; }
    try { this.schedules = await firstValueFrom(this.http.get<Schedule[]>(`/api/v1/school/examinations/${this.selectedExamId}/schedules`)); }
    catch (error: unknown) { this.error = this.apiMessage(error, 'Schedules could not be loaded.'); }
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
      const response = await firstValueFrom(this.http.get<{ students: ExamStudent[] }>(`/api/v1/school/examinations/schedules/${schedule.id}/marks`));
      this.markStudents = response.students;
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The marks roster could not be loaded.'); this.markStudents = []; }
    finally { this.marksLoading = false; }
  }

  async saveMarks(): Promise<void> {
    if (!this.activeSchedule) return;
    this.saving = true; this.error = ''; this.success = '';
    const records = this.markStudents.filter((student) => student.status !== null).map((student) => ({ studentId: student.id, status: student.status, ...(student.status === 'SCORED' ? { marks: student.marks } : {}), note: student.note || undefined }));
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/examinations/schedules/${this.activeSchedule.id}/marks`, { records }));
      await this.openMarks(this.activeSchedule); await this.loadSchedules(); await this.loadWorkspace();
      this.success = 'Student results saved.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Marks could not be saved. Enter a valid score for each scored student.'); }
    finally { this.saving = false; }
  }

  async loadReports(): Promise<void> {
    if (!this.selectedExamId || !this.reportSectionId) return;
    this.reportLoading = true; this.error = '';
    const params = new HttpParams().set('sectionId', this.reportSectionId);
    try { this.report = await firstValueFrom(this.http.get<ReportData>(`/api/v1/school/examinations/${this.selectedExamId}/report-cards`, { params })); }
    catch (error: unknown) { this.report = null; this.error = this.apiMessage(error, 'Report cards could not be loaded.'); }
    finally { this.reportLoading = false; }
  }

  async completeExam(): Promise<void> {
    if (!this.selectedExamId || !confirm('Finalize this examination? Report cards will become read-only.')) return;
    this.saving = true; this.error = ''; this.success = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/examinations/${this.selectedExamId}/complete`, {}));
      await this.loadWorkspace();
      this.success = 'Examination finalized. Report cards are now read-only.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'The examination cannot be finalized until every active student has a result for each scheduled subject.'); }
    finally { this.saving = false; }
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
      await firstValueFrom(this.http.put(`/api/v1/school/examinations/${this.gradeExam.id}/grade-bands`, { bands }));
      this.gradeExam = null;
      await this.loadWorkspace();
      this.success = 'Grade thresholds updated.';
    } catch (error: unknown) { this.error = this.apiMessage(error, 'Grade thresholds could not be saved. Use unique grades and percentages from 0 to 100.'); }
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

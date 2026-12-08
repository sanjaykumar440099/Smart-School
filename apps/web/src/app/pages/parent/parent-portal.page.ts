import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../core/auth/session.service';

interface PortalChild {
  student: {
    id: string;
    admissionNumber: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    status: string;
  };
  enrollment: {
    academicYear: { id: string; name: string; isCurrent: boolean };
    section: { id: string; name: string; schoolClass: { name: string } };
  } | null;
  attendance: {
    summary: Record<string, number>;
    recent: { attendanceDate: string; status: string; note: string | null }[];
  };
  fees: {
    outstanding: number;
    invoices: {
      id: string;
      invoiceNumber: string;
      academicYear: string;
      dueDate: string;
      totalAmount: number;
      paidAmount: number;
      balance: number;
      status: string;
      payments: { receiptNumber: string; amount: number; refundedAmount: number; status: string; method: string; receivedAt: string }[];
    }[];
  };
  results: {
    id: string;
    name: string;
    academicYear: string;
    endDate: string;
    percentage: number | null;
    grade: string | null;
    passed: boolean | null;
    subjects: { subject: { id: string; code: string; name: string }; marks: number | null; maximumMarks: number; passingMarks: number; status: string }[];
  }[];
  learning: {
    tasks: {
      id: string;
      title: string;
      type: string;
      dueDate: string;
      maximumScore: number | null;
      subject: { name: string };
      submission: { status: string; score: number | null; feedback: string | null };
    }[];
    materials: { id: string; title: string; description: string | null; resourceUrl: string; createdAt: string; subject: { name: string } | null }[];
  };
  leaveRequests: { id: string; fromDate: string; toDate: string; reason: string; status: string; reviewNote: string | null; createdAt: string }[];
}

interface FamilyPortalData {
  schoolName: string;
  children: PortalChild[];
}

@Component({
  selector: 'app-parent-portal-page',
  imports: [CurrencyPipe, DatePipe, FormsModule],
  template: `
    <main class="portal-shell">
      <header class="portal-header">
        <a class="brand-mark" href="/">Smart School</a>
        <button class="btn btn-outline-secondary" type="button" (click)="logout()">Sign out</button>
      </header>

      <section class="portal-content">
        <div class="welcome-row">
          <div><p class="eyebrow">FAMILY PORTAL · {{ family?.schoolName || 'School' }}</p><h1>Welcome to your family space</h1><p class="intro">Attendance, fees, results, classwork, and leave requests for your linked children.</p></div>
          <button class="btn btn-outline-primary" type="button" (click)="loadFamily()" [disabled]="loading">Refresh</button>
        </div>

        @if (error) { <div class="notice error" role="alert">{{ error }}</div> }
        @if (success) { <div class="notice success" role="status">{{ success }}</div> }
        @if (loading) { <div class="empty-card">Loading family records…</div> }
        @else if (!children.length) {
          <section class="empty-card"><div class="empty-icon">⌂</div><h2>No children are linked yet</h2><p>Ask the school office to create your Parent account and link it to the guardian record using the same email address.</p></section>
        }
        @else {
          <nav class="child-switcher" aria-label="Choose a child">
            @for (child of children; track child.student.id) {
              <button type="button" [class.active]="selectedStudentId === child.student.id" (click)="selectChild(child.student.id)">
                <span class="avatar">{{ child.student.firstName.slice(0, 1) }}{{ child.student.lastName.slice(0, 1) }}</span>
                <span><strong>{{ child.student.firstName }} {{ child.student.lastName }}</strong><small>{{ child.enrollment ? child.enrollment.section.schoolClass.name + ' · ' + child.enrollment.section.name : child.student.admissionNumber }}</small></span>
              </button>
            }
          </nav>

          @if (activeChild; as child) {
            <section class="child-heading">
              <div><p class="eyebrow">STUDENT OVERVIEW</p><h2>{{ child.student.firstName }} {{ child.student.middleName || '' }} {{ child.student.lastName }}</h2><p>{{ child.student.admissionNumber }} <span>·</span> {{ child.enrollment?.academicYear?.name || 'No current class placement' }}</p></div>
              <span class="status-chip">{{ child.student.status }}</span>
            </section>

            <section class="stats-grid" aria-label="Student summary">
              <article><span>Attendance records · 30 days</span><strong>{{ attendanceCount(child) }}</strong><small>{{ child.attendance.summary['PRESENT'] || 0 }} present · {{ child.attendance.summary['ABSENT'] || 0 }} absent</small></article>
              <article><span>Outstanding fees</span><strong>{{ child.fees.outstanding | currency:'INR':'symbol':'1.0-2' }}</strong><small>{{ child.fees.invoices.length }} recent invoice{{ child.fees.invoices.length === 1 ? '' : 's' }}</small></article>
              <article><span>Published classwork</span><strong>{{ child.learning.tasks.length }}</strong><small>{{ pendingTasks(child) }} still awaiting review</small></article>
              <article><span>Completed examinations</span><strong>{{ child.results.length }}</strong><small>{{ child.results[0]?.name || 'No published results yet' }}</small></article>
            </section>

            <div class="portal-grid">
              <section class="portal-card attendance-card">
                <div class="card-heading"><div><p class="eyebrow">SCHOOL DAYS</p><h3>Recent attendance</h3></div><span>{{ attendanceCount(child) }} records</span></div>
                @if (!child.attendance.recent.length) { <p class="empty-copy">No attendance has been recorded in the last 30 days.</p> }
                <div class="attendance-list">@for (record of child.attendance.recent; track record.attendanceDate) {
                  <article><time>{{ record.attendanceDate | date:'EEE, d MMM':'UTC' }}</time><span [class]="'attendance-status ' + record.status.toLowerCase()">{{ record.status }}</span><small>{{ record.note || '—' }}</small></article>
                }</div>
              </section>

              <section class="portal-card fees-card">
                <div class="card-heading"><div><p class="eyebrow">ACCOUNT</p><h3>Fees and receipts</h3></div><strong>{{ child.fees.outstanding | currency:'INR':'symbol':'1.0-2' }} due</strong></div>
                @if (!child.fees.invoices.length) { <p class="empty-copy">No invoices have been issued for this student.</p> }
                <div class="invoice-list">@for (invoice of child.fees.invoices; track invoice.id) {
                  <article><div><strong>{{ invoice.invoiceNumber }}</strong><small>{{ invoice.academicYear }} · Due {{ invoice.dueDate | date:'d MMM y':'UTC' }}</small></div><div class="invoice-amount"><strong>{{ invoice.balance | currency:'INR':'symbol':'1.0-2' }}</strong><small>{{ invoice.status }}</small></div>
                    @if (invoice.payments.length) { <div class="receipt-list">@for (payment of invoice.payments; track payment.receiptNumber) { <span>Receipt {{ payment.receiptNumber }} · {{ payment.amount | currency:'INR':'symbol':'1.0-2' }} · {{ payment.receivedAt | date:'d MMM y' }} · {{ payment.status }}@if (payment.refundedAmount > 0) { · refunded {{ payment.refundedAmount | currency:'INR':'symbol':'1.0-2' }} }</span> }</div> }
                  </article>
                }</div>
              </section>

              <section class="portal-card results-card">
                <div class="card-heading"><div><p class="eyebrow">ACADEMIC PROGRESS</p><h3>Examination results</h3></div></div>
                @if (!child.results.length) { <p class="empty-copy">Completed examination results will appear here after the school publishes them.</p> }
                <div class="result-list">@for (result of child.results; track result.id) {
                  <article><header><div><strong>{{ result.name }}</strong><small>{{ result.academicYear }} · Ended {{ result.endDate | date:'d MMM y':'UTC' }}</small></div><div class="result-grade"><strong>{{ result.grade || (result.percentage !== null ? result.percentage + '%' : '—') }}</strong><small>{{ result.passed === null ? 'No grade' : result.passed ? 'Passed' : 'Needs attention' }}</small></div></header>
                    <div class="subject-results">@for (subject of result.subjects; track subject.subject.id) { <div><span>{{ subject.subject.name }}</span><strong>{{ subject.status === 'EXCUSED' ? 'Excused' : subject.marks + ' / ' + subject.maximumMarks }}</strong></div> }</div>
                  </article>
                }</div>
              </section>

              <section class="portal-card learning-card">
                <div class="card-heading"><div><p class="eyebrow">CLASSROOM</p><h3>Homework and learning</h3></div></div>
                @if (!child.learning.tasks.length) { <p class="empty-copy">There is no published classwork for the current class.</p> }
                <div class="task-list">@for (task of child.learning.tasks; track task.id) {
                  <article><div><strong>{{ task.title }}</strong><small>{{ task.subject.name }} · {{ task.type }} · Due {{ task.dueDate | date:'d MMM y':'UTC' }}</small></div><span [class]="'task-status ' + task.submission.status.toLowerCase()">{{ task.submission.status }}</span>
                    @if (task.submission.score !== null || task.submission.feedback) { <p class="feedback">@if (task.submission.score !== null) { Score: {{ task.submission.score }}{{ task.maximumScore !== null ? ' / ' + task.maximumScore : '' }}. } {{ task.submission.feedback }}</p> }
                  </article>
                }</div>
                @if (child.learning.materials.length) { <div class="material-list"><h4>Learning resources</h4>@for (material of child.learning.materials; track material.id) { <a [href]="material.resourceUrl" target="_blank" rel="noopener noreferrer"><span><strong>{{ material.title }}</strong><small>{{ material.subject?.name || 'Class resource' }} · Added {{ material.createdAt | date:'d MMM y' }}</small></span><b aria-hidden="true">↗</b></a> }</div> }
                <p class="portal-note">Assignment submissions and file uploads will be added in a later portal update.</p>
              </section>

              <section class="portal-card leave-card">
                <div class="card-heading"><div><p class="eyebrow">STUDENT SUPPORT</p><h3>Request leave</h3></div></div>
                <p class="empty-copy">Send a leave request to the school. Requests can be submitted for up to 31 days.</p>
                <form (ngSubmit)="submitLeave(child)">
                  <div class="date-row"><label>From<input class="form-control" type="date" name="leaveFrom" [min]="today" required [(ngModel)]="leaveForm.fromDate" /></label><label>To<input class="form-control" type="date" name="leaveTo" [min]="leaveForm.fromDate || today" required [(ngModel)]="leaveForm.toDate" /></label></div>
                  <label>Reason<textarea class="form-control" name="leaveReason" rows="3" minlength="2" maxlength="1000" required [(ngModel)]="leaveForm.reason"></textarea></label>
                  <button class="btn btn-primary" type="submit" [disabled]="submittingLeave">{{ submittingLeave ? 'Sending…' : 'Send leave request' }}</button>
                </form>
                <div class="leave-history"><h4>Request history</h4>
                  @if (!child.leaveRequests.length) { <p class="empty-copy">No leave requests yet.</p> }
                  @for (request of child.leaveRequests; track request.id) { <article><div><strong>{{ request.fromDate | date:'d MMM y':'UTC' }} – {{ request.toDate | date:'d MMM y':'UTC' }}</strong><small>{{ request.reason }}</small>@if (request.reviewNote) { <small>School note: {{ request.reviewNote }}</small> }</div><span [class]="'leave-status ' + request.status.toLowerCase()">{{ request.status }}</span></article> }
                </div>
              </section>
            </div>
          }
        }
      </section>
    </main>
  `,
  styles: [`
    :host { display:block; min-height:100%; background:var(--ss-background); color:var(--ss-ink); }
    .portal-shell { min-height:100vh; }
    .portal-header { display:flex; align-items:center; justify-content:space-between; padding:1rem clamp(1rem,4vw,3rem); border-bottom:1px solid rgba(100,116,139,.15); background:var(--ss-header); }
    .brand-mark { color:var(--ss-primary); font-weight:850; text-decoration:none; }
    .portal-content { max-width:76rem; margin:auto; padding:clamp(1.2rem,4vw,3rem); }
    .welcome-row,.child-heading,.card-heading { display:flex; align-items:center; justify-content:space-between; gap:1rem; }
    .welcome-row { margin-bottom:1.5rem; }
    h1,h2,h3,h4,p { margin-top:0; }
    h1 { margin-bottom:.45rem; font-size:clamp(1.7rem,4vw,2.6rem); font-weight:850; letter-spacing:-.03em; }
    h2 { margin-bottom:.35rem; font-size:1.55rem; font-weight:800; }
    h3 { margin:0; font-size:1.12rem; font-weight:800; }
    h4 { margin:0 0 .7rem; font-size:.94rem; font-weight:800; }
    .eyebrow { margin:0 0 .45rem; color:var(--ss-secondary); font-size:.7rem; font-weight:850; letter-spacing:.13em; text-transform:uppercase; }
    .intro,.child-heading p:not(.eyebrow),.empty-copy { color:var(--ss-muted); line-height:1.6; }
    .intro { margin-bottom:0; }
    .btn-outline-primary { color:var(--ss-primary); border-color:var(--ss-primary); }
    .notice { margin:0 0 1rem; padding:.85rem 1rem; border-radius:.7rem; }
    .notice.error { color:#9c241b; background:#fff0ee; }
    .notice.success { color:#176b42; background:#eaf8f0; }
    .empty-card { margin:1rem auto; padding:clamp(2rem,6vw,4rem); border:1px solid rgba(100,116,139,.16); border-radius:1.1rem; background:var(--ss-header); text-align:center; }
    .empty-card h2 { margin:.5rem 0; }
    .empty-card p { max-width:38rem; margin:.5rem auto 0; color:var(--ss-muted); line-height:1.6; }
    .empty-icon { color:var(--ss-primary); font-size:2rem; }
    .child-switcher { display:flex; gap:.65rem; overflow-x:auto; padding:.15rem .1rem 1rem; }
    .child-switcher button { display:flex; align-items:center; gap:.75rem; min-width:13rem; padding:.75rem .9rem; border:1px solid rgba(100,116,139,.18); border-radius:.9rem; background:var(--ss-header); color:inherit; text-align:left; }
    .child-switcher button.active { border-color:var(--ss-primary); box-shadow:0 0 0 2px color-mix(in srgb,var(--ss-primary) 16%,transparent); }
    .child-switcher button>span:last-child { display:grid; gap:.18rem; }
    .child-switcher small,.invoice-list small,.result-list small,.task-list small,.material-list small,.leave-history small { display:block; margin-top:.22rem; color:var(--ss-muted); font-size:.78rem; }
    .avatar { display:grid; place-items:center; flex:0 0 2.5rem; width:2.5rem; height:2.5rem; border-radius:50%; background:color-mix(in srgb,var(--ss-primary) 13%,white); color:var(--ss-primary); font-weight:850; }
    .child-heading { margin:1rem 0; padding:1.25rem 1.4rem; border:1px solid rgba(100,116,139,.14); border-radius:1rem; background:var(--ss-header); }
    .child-heading p:last-child { margin:0; }
    .child-heading p span { padding:0 .3rem; }
    .status-chip,.attendance-status,.task-status,.leave-status { display:inline-flex; align-items:center; border-radius:999px; padding:.35rem .65rem; font-size:.7rem; font-weight:800; }
    .status-chip { color:#176b42; background:#eaf8f0; }
    .stats-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:.8rem; margin:1rem 0; }
    .stats-grid article,.portal-card { border:1px solid rgba(100,116,139,.15); border-radius:1rem; background:var(--ss-header); box-shadow:0 .7rem 2rem rgba(15,23,42,.035); }
    .stats-grid article { display:grid; gap:.35rem; min-height:7.5rem; padding:1rem; }
    .stats-grid span,.stats-grid small { color:var(--ss-muted); font-size:.78rem; }
    .stats-grid strong { font-size:1.35rem; font-weight:850; }
    .portal-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:1rem; margin-top:1rem; align-items:start; }
    .portal-card { min-width:0; padding:1.2rem; }
    .card-heading { margin-bottom:1rem; }
    .card-heading>span,.card-heading>strong { color:var(--ss-secondary); font-size:.8rem; }
    .attendance-list,.invoice-list,.result-list,.task-list,.leave-history { display:grid; gap:.55rem; }
    .attendance-list article { display:grid; grid-template-columns:1.2fr .8fr 1fr; align-items:center; gap:.6rem; padding:.65rem 0; border-top:1px solid rgba(100,116,139,.1); }
    .attendance-list time,.attendance-list small { color:var(--ss-muted); font-size:.8rem; }
    .attendance-status.present,.task-status.reviewed,.leave-status.approved { color:#176b42; background:#eaf8f0; }
    .attendance-status.absent,.task-status.missing,.leave-status.rejected { color:#9c241b; background:#fff0ee; }
    .attendance-status.late,.attendance-status.excused,.task-status.pending,.leave-status.pending { color:#8a5700; background:#fff6df; }
    .invoice-list article,.result-list article,.task-list article,.leave-history article { padding:.8rem 0; border-top:1px solid rgba(100,116,139,.1); }
    .invoice-list article { display:grid; grid-template-columns:1fr auto; gap:.45rem .75rem; }
    .invoice-list article>div:first-child small { line-height:1.4; }
    .invoice-amount { text-align:right; }
    .receipt-list { grid-column:1 / -1; display:grid; gap:.2rem; padding-top:.3rem; color:var(--ss-muted); font-size:.75rem; }
    .result-list article>header,.task-list article { display:flex; align-items:flex-start; justify-content:space-between; gap:.75rem; }
    .result-grade { text-align:right; }
    .subject-results { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:.3rem .8rem; margin-top:.7rem; }
    .subject-results div { display:flex; justify-content:space-between; gap:.5rem; padding:.4rem 0; border-top:1px solid rgba(100,116,139,.08); font-size:.78rem; }
    .feedback { flex-basis:100%; margin:.35rem 0 0; color:var(--ss-secondary); font-size:.8rem; }
    .material-list { margin-top:1.2rem; }
    .material-list a { display:flex; align-items:center; justify-content:space-between; gap:.8rem; padding:.7rem 0; border-top:1px solid rgba(100,116,139,.1); color:inherit; text-decoration:none; }
    .material-list a:hover strong { color:var(--ss-primary); }
    .material-list a>b { color:var(--ss-primary); }
    .portal-note { margin:.8rem 0 0; color:var(--ss-muted); font-size:.75rem; }
    .leave-card form { display:grid; gap:.75rem; }
    .date-row { display:grid; grid-template-columns:1fr 1fr; gap:.7rem; }
    .leave-card label { display:grid; gap:.35rem; margin:0; font-size:.8rem; font-weight:700; }
    .leave-card .btn { justify-self:start; background:var(--ss-primary); border-color:var(--ss-primary); }
    .leave-history { margin-top:1.5rem; }
    .leave-history article { display:flex; align-items:flex-start; justify-content:space-between; gap:.75rem; }
    .leave-history article>div { min-width:0; }
    @media (max-width:850px) { .stats-grid { grid-template-columns:repeat(2,1fr); } .portal-grid { grid-template-columns:1fr; } }
    @media (max-width:560px) { .welcome-row { align-items:flex-start; flex-direction:column; } .welcome-row .btn { align-self:stretch; } .child-heading { align-items:flex-start; } .stats-grid { grid-template-columns:1fr 1fr; } .stats-grid article { padding:.8rem; } .attendance-list article { grid-template-columns:1fr auto; } .attendance-list small { grid-column:1 / -1; } .subject-results { grid-template-columns:1fr; } }
  `],
})
export class ParentPortalPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  family: FamilyPortalData | null = null;
  selectedStudentId = '';
  loading = true;
  submittingLeave = false;
  error = '';
  success = '';
  today = this.localDate(new Date());
  leaveForm = { fromDate: '', toDate: '', reason: '' };

  get children(): PortalChild[] {
    return this.family?.children ?? [];
  }

  get activeChild(): PortalChild | undefined {
    return this.children.find(({ student }) => student.id === this.selectedStudentId) ?? this.children[0];
  }

  async ngOnInit(): Promise<void> {
    await this.loadFamily();
  }

  async loadFamily(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      this.family = await firstValueFrom(this.http.get<FamilyPortalData>('/api/v1/school/portal/family'));
      if (!this.children.some(({ student }) => student.id === this.selectedStudentId)) this.selectedStudentId = this.children[0]?.student.id ?? '';
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Family records could not be loaded. Refresh the page or contact the school office.';
    } finally {
      this.loading = false;
    }
  }

  selectChild(studentId: string): void {
    this.selectedStudentId = studentId;
    this.success = '';
    this.leaveForm = { fromDate: '', toDate: '', reason: '' };
  }

  attendanceCount(child: PortalChild): number {
    return Object.values(child.attendance.summary).reduce((sum, count) => sum + count, 0);
  }

  pendingTasks(child: PortalChild): number {
    return child.learning.tasks.filter(({ submission }) => submission.status === 'PENDING').length;
  }

  async submitLeave(child: PortalChild): Promise<void> {
    this.submittingLeave = true;
    this.error = '';
    this.success = '';
    try {
      await firstValueFrom(this.http.post('/api/v1/school/portal/family/leave-requests', {
        studentId: child.student.id,
        ...this.leaveForm,
      }));
      this.leaveForm = { fromDate: '', toDate: '', reason: '' };
      this.success = 'Leave request sent to the school.';
      await this.loadFamily();
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The leave request could not be sent. Check the dates and try again.';
    } finally {
      this.submittingLeave = false;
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

  private apiMessage(error: unknown): string | null {
    if (typeof error !== 'object' || error === null || !('error' in error)) return null;
    const body = error.error;
    return typeof body === 'object' && body !== null && 'message' in body
      ? Array.isArray(body.message) ? body.message.join(' ') : typeof body.message === 'string' ? body.message : null
      : null;
  }
}

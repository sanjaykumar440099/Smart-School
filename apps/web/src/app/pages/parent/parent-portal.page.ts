import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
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

interface FamilyCommunicationData {
  guardians: { id: string; firstName: string; lastName: string }[];
  announcements: { id: string; title: string; body: string; audience: string; publishedAt: string | null; section: { name: string; schoolClass: { name: string } } | null }[];
  events: { id: string; title: string; description: string | null; eventType: string; startDate: string; endDate: string; startTime: string | null; endTime: string | null; isAllDay: boolean; section: { name: string; schoolClass: { name: string } } | null }[];
  threads: { id: string; subject: string; status: 'OPEN' | 'CLOSED'; lastMessageAt: string; guardian: { firstName: string; lastName: string }; messages: { id: string; body: string; createdAt: string; senderId: string }[] }[];
  notifications: CommunicationNotification[];
  unreadCount: number;
}

interface CommunicationNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  target: string;
  readAt: string | null;
  createdAt: string;
}

interface FamilyThreadMessage {
  id: string;
  body: string;
  createdAt: string;
  senderId: string;
  isMine: boolean;
}

interface ParentTransportAllocation {
  student: { id: string };
  academicYear: { name: string };
  route: { code: string; name: string; vehicle: { registrationNumber: string; vehicleType: string }; driver: { firstName: string; lastName: string; phone: string }; };
  pickupStop: { name: string; scheduledTime: string; address: string | null };
  dropoffStop: { name: string; scheduledTime: string; address: string | null };
}

interface ParentLibraryLoan {
  id: string;
  dueDate: string;
  student: { id: string };
  copy: { accessionNumber: string; book: { title: string; author: string; category: string | null } };
}

@Component({
  selector: 'app-parent-portal-page',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink],
  template: `
    <main class="portal-shell">
      <header class="portal-header">
        <a class="brand-mark" routerLink="/">Smart School</a>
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

          <section class="family-communications" id="communications">
            <div class="communications-title"><div><p class="eyebrow">SCHOOL COMMUNITY</p><h2>Announcements and messages</h2></div><div class="notification-actions"><span>{{ communication?.unreadCount || 0 }} unread</span><button type="button" class="text-button" (click)="markAllNotificationsRead()" [disabled]="!communication?.unreadCount">Mark all read</button></div></div>
            <div class="communications-grid">
              <section class="portal-card communication-card">
                <div class="card-heading"><div><p class="eyebrow">SCHOOL UPDATES</p><h3>Announcements</h3></div></div>
                @if (!communication?.announcements?.length) { <p class="empty-copy">School announcements will appear here.</p> }
                @for (announcement of communication?.announcements; track announcement.id) { <article class="family-announcement"><div class="communication-meta"><span>{{ announcement.section ? announcement.section.schoolClass.name + ' · ' + announcement.section.name : 'Whole school' }}</span><time>{{ announcement.publishedAt | date:'d MMM y, h:mm a' }}</time></div><h4>{{ announcement.title }}</h4><p>{{ announcement.body }}</p></article> }
              </section>
              <section class="portal-card communication-card">
                <div class="card-heading"><div><p class="eyebrow">UPCOMING</p><h3>School calendar</h3></div></div>
                @if (!communication?.events?.length) { <p class="empty-copy">No upcoming school events.</p> }
                @for (event of communication?.events; track event.id) { <article class="family-event"><time>{{ event.startDate | date:'d MMM y':'UTC' }}@if (event.endDate !== event.startDate) { - {{ event.endDate | date:'d MMM y':'UTC' }} }</time><div><strong>{{ event.title }}</strong><small>{{ event.eventType.replace('_', ' ') }} · {{ event.section ? event.section.schoolClass.name + ' · ' + event.section.name : 'Whole school' }} · {{ event.isAllDay ? 'All day' : event.startTime + '–' + event.endTime }}</small>@if (event.description) { <p>{{ event.description }}</p> }</div></article> }
              </section>
              <section class="portal-card communication-card notification-card">
                <div class="card-heading"><div><p class="eyebrow">IN-APP ALERTS</p><h3>Notifications</h3></div><span>{{ communication?.unreadCount || 0 }} unread</span></div>
                @if (!communication?.notifications?.length) { <p class="empty-copy">You are all caught up.</p> }
                @for (notification of communication?.notifications; track notification.id) { <article class="family-notification" [class.unread]="!notification.readAt"><button type="button" (click)="openNotification(notification)"><strong>{{ notification.title }}</strong><small>{{ notification.body }}</small><time>{{ notification.createdAt | date:'d MMM, h:mm a' }}</time></button>@if (!notification.readAt) { <span aria-label="Unread">●</span> }</article> }
              </section>
              <section class="portal-card communication-card contact-card">
                <div class="card-heading"><div><p class="eyebrow">FAMILY SUPPORT</p><h3>Contact the school</h3></div></div>
                <form class="contact-form" (ngSubmit)="startThread()">
                  <label>For guardian<select class="form-select" name="contactGuardian" required [(ngModel)]="threadForm.guardianId"><option value="">Choose family contact</option>@for (guardian of communication?.guardians; track guardian.id) { <option [value]="guardian.id">{{ guardian.firstName }} {{ guardian.lastName }}</option> }</select></label>
                  <label>Subject<input class="form-control" name="threadSubject" required minlength="3" maxlength="160" [(ngModel)]="threadForm.subject" /></label>
                  <label>Message<textarea class="form-control" name="threadMessage" rows="3" required minlength="2" maxlength="4000" [(ngModel)]="threadForm.message"></textarea></label>
                  <button class="btn btn-primary" type="submit" [disabled]="startingThread">{{ startingThread ? 'Sending…' : 'Send to school' }}</button>
                </form>
                <div class="family-thread-list"><h4>Your conversations</h4>
                  @if (!communication?.threads?.length) { <p class="empty-copy">You do not have any conversations yet.</p> }
                  @for (thread of communication?.threads; track thread.id) { <button type="button" [class.active]="selectedThreadId === thread.id" (click)="openFamilyThread(thread.id)"><span><strong>{{ thread.subject }}</strong><small>{{ thread.guardian.firstName }} {{ thread.guardian.lastName }} · {{ thread.status }}</small></span><time>{{ thread.lastMessageAt | date:'d MMM' }}</time></button> }
                </div>
                @if (selectedFamilyThread; as thread) { <div class="family-chat"><h4>{{ thread.subject }}</h4><div class="family-chat-messages">@for (message of familyThreadMessages; track message.id) { <article [class.mine]="message.isMine"><p>{{ message.body }}</p><small>{{ message.isMine ? 'You' : 'School' }} · {{ message.createdAt | date:'d MMM, h:mm a' }}</small></article> }</div>
                  @if (thread.status === 'OPEN') { <form class="reply-form" (ngSubmit)="replyToSchool()"><textarea class="form-control" name="familyReply" rows="2" required maxlength="4000" [(ngModel)]="familyReply"></textarea><button class="btn btn-primary" type="submit" [disabled]="sendingFamilyReply">Reply</button></form> } @else { <p class="empty-copy">This conversation is closed. Start a new message to contact the school.</p> }
                </div> }
              </section>
            </div>
          </section>

          @if (activeChild; as child) {
            <section class="child-heading">
              <div><p class="eyebrow">STUDENT OVERVIEW</p><h2>{{ child.student.firstName }} {{ child.student.middleName || '' }} {{ child.student.lastName }}</h2><p>{{ child.student.admissionNumber }} <span>·</span> {{ child.enrollment?.academicYear?.name || 'No current class placement' }}</p></div>
              <span class="status-chip">{{ child.student.status }}</span>
            </section>

            @if (transportAvailable) {
              <section class="portal-card transport-card">
                <div class="card-heading"><div><p class="eyebrow">SCHOOL TRANSPORT</p><h3>Route and pickup details</h3></div>@if (transportFor(child.student.id); as transport) { <span>{{ transport.academicYear.name }}</span> }</div>
                @if (transportFor(child.student.id); as transport) {
                  <div class="transport-details"><div><strong>{{ transport.route.code }} · {{ transport.route.name }}</strong><small>{{ transport.route.vehicle.vehicleType }} · {{ transport.route.vehicle.registrationNumber }}</small></div><div><span>Pickup</span><strong>{{ transport.pickupStop.name }} · {{ transport.pickupStop.scheduledTime }}</strong>@if (transport.pickupStop.address) { <small>{{ transport.pickupStop.address }}</small> }</div><div><span>Drop-off</span><strong>{{ transport.dropoffStop.name }} · {{ transport.dropoffStop.scheduledTime }}</strong>@if (transport.dropoffStop.address) { <small>{{ transport.dropoffStop.address }}</small> }</div><div><span>Driver</span><strong>{{ transport.route.driver.firstName }} {{ transport.route.driver.lastName }}</strong><a [href]="'tel:' + transport.route.driver.phone">{{ transport.route.driver.phone }}</a></div></div>
                } @else { <p class="empty-copy">No current transport allocation is assigned for this child.</p> }
                <p class="portal-note">Times follow the school’s published route schedule. Contact the school office to report a change.</p>
              </section>
            }

            @if (libraryAvailable) {
              <section class="portal-card family-library-card">
                <div class="card-heading"><div><p class="eyebrow">SCHOOL LIBRARY</p><h3>Borrowed books</h3></div><span>{{ libraryLoansFor(child.student.id).length }} active</span></div>
                @if (!libraryLoansFor(child.student.id).length) { <p class="empty-copy">This child has no books checked out.</p> }
                <div class="family-library-list">@for (loan of libraryLoansFor(child.student.id); track loan.id) { <article><div><strong>{{ loan.copy.book.title }}</strong><small>{{ loan.copy.book.author }} · Copy {{ loan.copy.accessionNumber }}</small></div><div [class.overdue]="isLibraryLoanOverdue(loan)"><span>{{ isLibraryLoanOverdue(loan) ? 'Overdue' : 'Due' }}</span><strong>{{ loan.dueDate | date:'d MMM y':'UTC' }}</strong></div></article> }</div>
                <p class="portal-note">Contact the school library to renew or return a book.</p>
              </section>
            }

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
})
export class ParentPortalPage implements OnInit {
  private readonly http = inject(HttpClient);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  family: FamilyPortalData | null = null;
  communication: FamilyCommunicationData | null = null;
  transportByStudent: Record<string, ParentTransportAllocation> = {};
  transportAvailable = false;
  libraryByStudent: Record<string, ParentLibraryLoan[]> = {};
  libraryAvailable = false;
  selectedStudentId = '';
  selectedThreadId = '';
  familyThreadMessages: FamilyThreadMessage[] = [];
  threadForm = { guardianId: '', subject: '', message: '' };
  familyReply = '';
  loading = true;
  submittingLeave = false;
  startingThread = false;
  sendingFamilyReply = false;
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

  get selectedFamilyThread(): FamilyCommunicationData['threads'][number] | undefined {
    return this.communication?.threads.find(({ id }) => id === this.selectedThreadId);
  }

  async ngOnInit(): Promise<void> {
    await this.loadFamily();
  }

  async loadFamily(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [family, communication] = await Promise.all([
        firstValueFrom(this.http.get<FamilyPortalData>('/api/v1/school/portal/family')),
        firstValueFrom(this.http.get<FamilyCommunicationData>('/api/v1/school/communications/portal')),
      ]);
      this.family = family;
      this.communication = communication;
      await this.loadTransport();
      await this.loadLibrary();
      if (!this.children.some(({ student }) => student.id === this.selectedStudentId)) this.selectedStudentId = this.children[0]?.student.id ?? '';
      if (!communication.threads.some(({ id }) => id === this.selectedThreadId)) this.selectedThreadId = communication.threads[0]?.id ?? '';
      if (this.selectedThreadId) await this.loadFamilyThreadMessages(this.selectedThreadId);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Family records could not be loaded. Refresh the page or contact the school office.';
    } finally {
      this.loading = false;
    }
  }

  transportFor(studentId: string): ParentTransportAllocation | undefined {
    return this.transportByStudent[studentId];
  }

  libraryLoansFor(studentId: string): ParentLibraryLoan[] {
    return this.libraryByStudent[studentId] ?? [];
  }

  isLibraryLoanOverdue(loan: ParentLibraryLoan): boolean {
    return loan.dueDate.slice(0, 10) < this.today;
  }

  private async loadTransport(): Promise<void> {
    try {
      const response = await firstValueFrom(this.http.get<{ items: ParentTransportAllocation[] }>('/api/v1/school/transport/portal'));
      this.transportAvailable = true;
      this.transportByStudent = Object.fromEntries(response.items.map((item) => [item.student.id, item]));
    } catch {
      this.transportAvailable = false;
      this.transportByStudent = {};
    }
  }

  private async loadLibrary(): Promise<void> {
    try {
      const response = await firstValueFrom(this.http.get<{ items: ParentLibraryLoan[] }>('/api/v1/school/library/portal'));
      this.libraryAvailable = true;
      this.libraryByStudent = response.items.reduce<Record<string, ParentLibraryLoan[]>>((items, loan) => {
        (items[loan.student.id] ??= []).push(loan);
        return items;
      }, {});
    } catch {
      this.libraryAvailable = false;
      this.libraryByStudent = {};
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

  async openFamilyThread(threadId: string): Promise<void> {
    this.selectedThreadId = threadId;
    try {
      await this.loadFamilyThreadMessages(threadId);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The conversation could not be loaded.';
    }
  }

  async loadFamilyThreadMessages(threadId: string): Promise<void> {
    const response = await firstValueFrom(this.http.get<{ items: FamilyThreadMessage[] }>(`/api/v1/school/communications/portal/threads/${threadId}/messages`));
    this.familyThreadMessages = response.items;
  }

  async startThread(): Promise<void> {
    this.startingThread = true;
    this.error = '';
    this.success = '';
    try {
      const thread = await firstValueFrom(this.http.post<{ id: string }>('/api/v1/school/communications/portal/threads', this.threadForm));
      this.threadForm = { guardianId: '', subject: '', message: '' };
      this.success = 'Your message was sent to the school.';
      await this.loadFamily();
      await this.openFamilyThread(thread.id);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Your message could not be sent.';
    } finally {
      this.startingThread = false;
    }
  }

  async replyToSchool(): Promise<void> {
    if (!this.selectedThreadId || !this.familyReply.trim()) return;
    this.sendingFamilyReply = true;
    this.error = '';
    try {
      await firstValueFrom(this.http.post(`/api/v1/school/communications/portal/threads/${this.selectedThreadId}/messages`, { body: this.familyReply }));
      this.familyReply = '';
      await this.loadFamily();
      await this.loadFamilyThreadMessages(this.selectedThreadId);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Your reply could not be sent.';
    } finally {
      this.sendingFamilyReply = false;
    }
  }

  async markNotificationRead(notification: CommunicationNotification): Promise<void> {
    if (notification.readAt) return;
    await firstValueFrom(this.http.patch(`/api/v1/school/communications/notifications/${notification.id}/read`, {}));
    notification.readAt = new Date().toISOString();
    if (this.communication) this.communication.unreadCount = Math.max(0, this.communication.unreadCount - 1);
  }

  async markAllNotificationsRead(): Promise<void> {
    if (!this.communication?.unreadCount) return;
    try {
      await firstValueFrom(this.http.patch('/api/v1/school/communications/notifications/read-all', {}));
      for (const notification of this.communication.notifications) notification.readAt ??= new Date().toISOString();
      this.communication.unreadCount = 0;
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Notifications could not be marked read.';
    }
  }

  async openNotification(notification: CommunicationNotification): Promise<void> {
    try {
      await this.markNotificationRead(notification);
      const threadId = /[?&]thread=([0-9a-f-]+)/i.exec(notification.target)?.[1];
      if (threadId && this.communication?.threads.some(({ id }) => id === threadId)) await this.openFamilyThread(threadId);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The notification could not be opened.';
    }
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

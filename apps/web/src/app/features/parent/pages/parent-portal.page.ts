import { ParentPortalService } from '../services/parent-portal.service';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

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
  templateUrl: './parent-portal.page.html',

  styleUrl: './parent-portal.page.scss',
})
export class ParentPortalPage implements OnInit {
  private readonly api = inject(ParentPortalService);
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
        firstValueFrom(this.api.get<FamilyPortalData>('/portal/family')),
        firstValueFrom(this.api.get<FamilyCommunicationData>('/communications/portal')),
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
      const response = await firstValueFrom(this.api.get<{ items: ParentTransportAllocation[] }>('/transport/portal'));
      this.transportAvailable = true;
      this.transportByStudent = Object.fromEntries(response.items.map((item) => [item.student.id, item]));
    } catch {
      this.transportAvailable = false;
      this.transportByStudent = {};
    }
  }

  private async loadLibrary(): Promise<void> {
    try {
      const response = await firstValueFrom(this.api.get<{ items: ParentLibraryLoan[] }>('/library/portal'));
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
    const response = await firstValueFrom(this.api.get<{ items: FamilyThreadMessage[] }>(`/communications/portal/threads/${threadId}/messages`));
    this.familyThreadMessages = response.items;
  }

  async startThread(): Promise<void> {
    this.startingThread = true;
    this.error = '';
    this.success = '';
    try {
      const thread = await firstValueFrom(this.api.post<{ id: string }>('/communications/portal/threads', this.threadForm));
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
      await firstValueFrom(this.api.post(`/communications/portal/threads/${this.selectedThreadId}/messages`, { body: this.familyReply }));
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
    await firstValueFrom(this.api.patch(`/communications/notifications/${notification.id}/read`, {}));
    notification.readAt = new Date().toISOString();
    if (this.communication) this.communication.unreadCount = Math.max(0, this.communication.unreadCount - 1);
  }

  async markAllNotificationsRead(): Promise<void> {
    if (!this.communication?.unreadCount) return;
    try {
      await firstValueFrom(this.api.patch('/communications/notifications/read-all', {}));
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
      await firstValueFrom(this.api.post('/portal/family/leave-requests', {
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

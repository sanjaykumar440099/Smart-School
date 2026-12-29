import { canPerform } from '../../../core/navigation/sidebar.service';
import { ContentEditorComponent } from '../../../shared/content-editor/content-editor.component';
import { SchoolTextPipe, type ContentTranslation } from '../../../core/i18n/school-text.pipe';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { CommunicationsService } from '../services/communications.service';
import { DatePickerComponent } from '../students/date-picker/date-picker.component';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

interface SchoolSectionOption {
  id: string;
  name: string;
}

interface CommunicationNotification {
  id: string;
  kind: string;
  titleHi?: string | null;
  bodyHi?: string | null;
  title: string;
  body: string;
  target: string;
  readAt: string | null;
  createdAt: string;
}

interface CommunicationThreadRow {
  id: string;
  subject: string;
  status: 'OPEN' | 'CLOSED';
  lastMessageAt: string;
  guardian: { firstName: string; lastName: string };
  parent: { firstName: string; lastName: string; email: string } | null;
  messages: { body: string; createdAt: string; senderId: string }[];
}

interface ThreadMessage {
  id: string;
  body: string;
  createdAt: string;
  senderId: string;
  isMine: boolean;
}

interface CommunicationsOverview {
  classes: { id: string; name: string; sections: SchoolSectionOption[] }[];
  announcements: { translations?: ContentTranslation[]; id: string; title: string; body: string; audience: string; status: string; publishedAt: string | null; createdAt: string; section: { name: string; schoolClass: { name: string } } | null }[];
  events: { translations?: ContentTranslation[]; id: string; title: string; description: string | null; eventType: string; startDate: string; endDate: string; startTime: string | null; endTime: string | null; isAllDay: boolean; status: string; section: { name: string; schoolClass: { name: string } } | null }[];
  threads: CommunicationThreadRow[];
}

@Component({
  selector: 'app-school-communications-page',
  imports: [ContentEditorComponent, SchoolTextPipe, TranslatePipe, DatePipe, FormsModule, RouterLink, DatePickerComponent],
  templateUrl: './communications.page.html',
  styleUrl: './communications.page.scss',
})
export class SchoolCommunicationsPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  readonly canWrite = canPerform('school:communications:manage');

  readonly language = inject(LanguageService);
  private readonly api = inject(CommunicationsService);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  overview: CommunicationsOverview | null = null;
  notifications: CommunicationNotification[] = [];
  unreadCount = 0;
  selectedThreadId = '';
  threadMessages: ThreadMessage[] = [];
  announcementForm = { titleHi: '', bodyHi: '', title: '', body: '', audience: 'SCHOOL', sectionId: '' };
  eventForm = { titleHi: '', descriptionHi: '', title: '', description: '', eventType: 'SCHOOL_EVENT', sectionId: '', startDate: '', endDate: '', startTime: '', endTime: '', isAllDay: true };
  replyBody = '';
  loading = true;
  savingAnnouncement = false;
  savingEvent = false;
  sendingReply = false;
  error = '';
  success = '';

  get sections(): (SchoolSectionOption & { className: string })[] {
    return (this.overview?.classes ?? []).flatMap((schoolClass) => schoolClass.sections.map((section) => ({ ...section, className: schoolClass.name })));
  }

  get selectedThread(): CommunicationThreadRow | undefined {
    return this.overview?.threads.find(({ id }) => id === this.selectedThreadId);
  }

  async ngOnInit(): Promise<void> {
    await this.refresh();
  }

  async refresh(): Promise<void> {
    this.loading = true;
    this.error = '';
    try {
      const [overview, notifications] = await Promise.all([
        firstValueFrom(this.api.get<CommunicationsOverview>('/communications/admin')),
        firstValueFrom(this.api.get<{ items: CommunicationNotification[]; unreadCount: number }>('/communications/notifications')),
      ]);
      this.overview = overview;
      this.notifications = notifications.items;
      this.unreadCount = notifications.unreadCount;
      if (!overview.threads.some(({ id }) => id === this.selectedThreadId)) {
        this.selectedThreadId = overview.threads[0]?.id ?? '';
        if (this.selectedThreadId) await this.loadThreadMessages(this.selectedThreadId);
      }
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The communications workspace could not be loaded.';
    } finally {
      this.loading = false;
      this.changes.markForCheck();
    }
  }

  sectionLabel(section: { name: string; schoolClass: { name: string } } | null): string {
    return section ? `${section.schoolClass.name} · ${section.name}` : 'Whole school';
  }

  async createAnnouncement(): Promise<void> {
    this.savingAnnouncement = true;
    this.error = '';
    this.success = '';
    try {
      await firstValueFrom(this.api.post('/communications/admin/announcements', {
        ...this.announcementForm,
        sectionId: this.announcementForm.audience === 'SECTION' ? this.announcementForm.sectionId : undefined,
      }));
      this.announcementForm = { titleHi: '', bodyHi: '', title: '', body: '', audience: 'SCHOOL', sectionId: '' };
      await this.refresh();
      this.success = 'Announcement saved as a draft.';
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The announcement could not be saved.';
    } finally {
      this.savingAnnouncement = false;
      this.changes.markForCheck();
    }
  }

  async publishAnnouncement(id: string): Promise<void> {
    await this.runAction('Announcement published to parent accounts.', () => firstValueFrom(this.api.post(`/communications/admin/announcements/${id}/publish`, {})));
  }

  async archiveAnnouncement(id: string): Promise<void> {
    await this.runAction('Announcement archived.', () => firstValueFrom(this.api.post(`/communications/admin/announcements/${id}/archive`, {})));
  }

  async createEvent(): Promise<void> {
    this.savingEvent = true;
    this.error = '';
    this.success = '';
    try {
      await firstValueFrom(this.api.post('/communications/admin/calendar', {
        ...this.eventForm,
        sectionId: this.eventForm.sectionId || undefined,
        description: this.eventForm.description.trim() || undefined,
        startTime: this.eventForm.isAllDay ? undefined : this.eventForm.startTime,
        endTime: this.eventForm.isAllDay ? undefined : this.eventForm.endTime,
      }));
      this.eventForm = { titleHi: '', descriptionHi: '', title: '', description: '', eventType: 'SCHOOL_EVENT', sectionId: '', startDate: '', endDate: '', startTime: '', endTime: '', isAllDay: true };
      await this.refresh();
      this.success = 'Calendar event added and parent accounts notified.';
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The calendar event could not be saved.';
    } finally {
      this.savingEvent = false;
      this.changes.markForCheck();
    }
  }

  async cancelEvent(id: string): Promise<void> {
    await this.runAction('Event cancelled; linked parent accounts were notified.', () => firstValueFrom(this.api.post(`/communications/admin/calendar/${id}/cancel`, {})));
  }

  async openThread(id: string): Promise<void> {
    this.selectedThreadId = id;
    this.error = '';
    try {
      await this.loadThreadMessages(id);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'Messages could not be loaded.';
    } finally {
      this.changes.markForCheck();
    }
  }

  async loadThreadMessages(id: string): Promise<void> {
    const result = await firstValueFrom(this.api.get<{ items: ThreadMessage[] }>(`/communications/admin/threads/${id}/messages`));
    this.threadMessages = result.items;
  }

  async sendReply(): Promise<void> {
    if (!this.selectedThreadId || !this.replyBody.trim()) return;
    this.sendingReply = true;
    this.error = '';
    try {
      await firstValueFrom(this.api.post(`/communications/admin/threads/${this.selectedThreadId}/messages`, { body: this.replyBody }));
      this.replyBody = '';
      await Promise.all([this.loadThreadMessages(this.selectedThreadId), this.refresh()]);
      this.success = 'Reply sent to the parent.';
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The reply could not be sent.';
    } finally {
      this.sendingReply = false;
      this.changes.markForCheck();
    }
  }

  async toggleThread(thread: CommunicationThreadRow): Promise<void> {
    const status = thread.status === 'OPEN' ? 'CLOSED' : 'OPEN';
    await this.runAction(`Thread ${status.toLowerCase()}.`, () => firstValueFrom(this.api.patch(`/communications/admin/threads/${thread.id}/status`, { status })));
  }

  async markRead(notification: CommunicationNotification): Promise<void> {
    if (notification.readAt) return;
    try {
      await firstValueFrom(this.api.patch(`/communications/notifications/${notification.id}/read`, {}));
      notification.readAt = new Date().toISOString();
      this.unreadCount = Math.max(0, this.unreadCount - 1);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The notification could not be marked read.';
    } finally {
      this.changes.markForCheck();
    }
  }

  async logout(): Promise<void> {
    await this.sessions.logout();
    await this.router.navigateByUrl('/login');
  }

  private async runAction(success: string, action: () => Promise<unknown>): Promise<void> {
    this.error = '';
    this.success = '';
    try {
      await action();
      await this.refresh();
      this.success = success;
      if (this.selectedThreadId) await this.loadThreadMessages(this.selectedThreadId);
    } catch (error: unknown) {
      this.error = this.apiMessage(error) ?? 'The action could not be completed.';
    } finally {
      this.changes.markForCheck();
    }
  }

  private apiMessage(error: unknown): string | null {
    if (typeof error !== 'object' || error === null || !('error' in error)) return null;
    const body = error.error;
    return typeof body === 'object' && body !== null && 'message' in body && typeof body.message === 'string' ? body.message : null;
  }
}

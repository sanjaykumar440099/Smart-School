import { PlatformOperationsApiService } from '../services/platform-operations-api.service';
import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { consoleError } from '../console/console-error';
import { PlatformReportingService, type FleetRow, type Insights } from '../services/platform-reporting.service';
type Mode = 'search' | 'support' | 'transport' | 'notifications' | 'parents';
const headings = {
  search: 'Platform search',
  support: 'Support desk',
  transport: 'GPS & Transport',
  notifications: 'Notifications',
  parents: 'Parent subscriptions',
};
interface Ticket {
  id: string;
  subject: string;
  description: string;
  closedAt: string | null;
  priority: string; assigneeId: string | null; updatedAt: string;
  replies: { body: string; actorEmail: string; at: string }[];
}
interface Bus {
  id: string;
  registrationNumber: string;
  paired: boolean;
  lastFixAt: string | null;
}
@Component({
  imports: [FormsModule, RouterLink, DatePipe],
  templateUrl: './platform-operations.page.html',
  styleUrl: './platform-operations.page.scss',
})
export class PlatformOperationsPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(PlatformOperationsApiService);
  private readonly reports = inject(PlatformReportingService);
  readonly mode = this.route.snapshot.data['mode'] as Mode;
  readonly title = headings[this.mode];
  readonly busy = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly fleet = signal<FleetRow[]>([]);
  readonly buses = signal<Bus[]>([]);
  readonly overview = signal<Insights | null>(null);
  readonly hits = signal<{ label: string; kind: string; path: string; search?: string }[]>([]);
  readonly tickets = signal<Ticket[]>([]);
  readonly total = signal(0);
  readonly token = signal('');
  recipientSchools = signal<{id: string; name: string}[]>([]);
  operators = signal<{id: string; firstName: string; lastName: string}[]>([]);
  deliveries = signal<{id: string; title: string; schoolId: string; status: string; recipientCount: number; canRetry: boolean; errorCode: string | null; createdAt: string}[]>([]);
  recipientName(id: string) { return this.recipientSchools().find(s => s.id === id)?.name ?? id; }
  notificationTitle = ''; notificationBody = ''; reply = '';
  editingTicket: Ticket | null = null;
  async saveTicket() {
    if (!this.editingTicket || this.saving()) return;
    this.saving.set(true); this.error.set('');
    try {
      const ticket = this.editingTicket;
      await firstValueFrom(this.api.patch('/operations/tickets/' + ticket.id, { version: ticket.updatedAt, priority: ticket.priority, assigneeId: ticket.assigneeId || undefined, status: ticket.closedAt ? 'CLOSED' : 'OPEN', reply: this.reply }));
      this.editingTicket = null; this.reply = ''; this.message.set('Ticket updated.'); await this.load();
    } catch(e) { this.error.set(consoleError(e)); } finally { this.saving.set(false); }
  }
  editTicket(ticket: Ticket) { this.editingTicket = { ...ticket }; this.reply = ''; }
  async sendNotification(id?: string) {
    if (this.saving()) return;
    this.saving.set(true); this.error.set('');
    try {
      const result = await firstValueFrom(this.api.post<{status: string}>(id ? '/operations/notifications/' + id + '/retry' : '/operations/notifications', id ? {} : { schoolId: this.selected, title: this.notificationTitle, body: this.notificationBody }));
      this.message.set(result.status === 'DELIVERED' ? 'Delivered to the school administrator inbox.' : 'Delivery failed. Review the delivery history and retry.');
      if (result.status === 'DELIVERED') { this.notificationTitle = ''; this.notificationBody = ''; }
      await this.load();
    } catch(e) { this.error.set(consoleError(e)); } finally { this.saving.set(false); }
  }
  selected = '';
  subject = '';
  description = '';
  email = '';
  end = '';
  query = '';
  page = 1;
  private revision = 0;
  private busRevision = 0;
  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe((p) => {
      this.query = p.get('search') ?? '';
      void this.load();
    });
  }
  async load() {
    const revision = ++this.revision;
    this.error.set('');
    this.busy.set(true);
    try {
      if (this.mode === 'support') {
        this.operators.set(await firstValueFrom(this.api.get<{id: string; firstName: string; lastName: string}[]>('/operations/operators')));
        const r = await firstValueFrom(
          this.api.get<{ items: Ticket[]; total: number }>('/operations/tickets', {
            params: { page: this.page },
          }),
        );
        if (revision === this.revision) {
          this.tickets.set(r.items);
          this.total.set(r.total);
        }
      } else if (this.mode === 'search') {
        const r = await firstValueFrom(
          this.api.get<ReturnType<typeof this.hits>>('/insights/search', {
            params: { search: this.query },
          }),
        );
        if (revision === this.revision) this.hits.set(r);
      } else if (this.mode === 'notifications') {
        const [schools, deliveries] = await Promise.all([firstValueFrom(this.api.get<{id: string; name: string}[]>('/operations/recipient-schools')), firstValueFrom(this.api.get<{items: {id: string; title: string; schoolId: string; status: string; recipientCount: number; canRetry: boolean; errorCode: string | null; createdAt: string}[]; total: number}>('/operations/notifications', {params: {page: this.page}}))]);
        if (revision !== this.revision) return;
        this.recipientSchools.set(schools); this.deliveries.set(deliveries.items); this.total.set(deliveries.total);
      }
      else this.fleet.set(await this.reports.fleet());
    } catch (e) {
      if (revision === this.revision) this.error.set(consoleError(e));
    } finally {
      if (revision === this.revision) this.busy.set(false);
    }
  }
  async choose() {
    const seq = ++this.busRevision;
    this.token.set('');
    this.message.set('');
    this.error.set('');
    this.buses.set([]);
    if (this.mode === 'transport' && this.selected)
      try {
        const list = await firstValueFrom(
          this.api.get<Bus[]>('/operations/schools/' + this.selected + '/buses'),
        );
        if (seq === this.busRevision) this.buses.set(list);
      } catch (e) {
        if (seq === this.busRevision) this.error.set(consoleError(e));
      }
  }
  async act(action: 'open' | 'close' | 'pair' | 'extend', id = '') {
    if (this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.message.set('');
    this.token.set('');
    const base = '/operations/';
    try {
      if (action === 'open') {
        await firstValueFrom(
          this.api.post(base + 'tickets', { subject: this.subject, description: this.description }),
        );
        this.subject = this.description = '';
        this.page = 1;
        await this.load();
      }
      if (action === 'close') {
        await firstValueFrom(this.api.patch(base + 'tickets/' + id + '/close', {}));
        await this.load();
      }
      if (action === 'pair') {
        const r = await firstValueFrom(
          this.api.post<{ token: string }>(base + 'schools/' + this.selected + '/buses/' + id + '/pair', {}),
        );
        await this.choose();
        this.token.set(r.token);
      }
      if (action === 'extend') {
        await firstValueFrom(
          this.api.post(base + 'schools/' + this.selected + '/parent-term', {
            email: this.email,
            endDate: this.end,
          }),
        );
        this.email = this.end = '';
      }
      this.message.set('Saved.');
    } catch (e) {
      this.error.set(consoleError(e));
    } finally {
      this.saving.set(false);
    }
  }
}

import { PlatformConsoleApiService } from '../services/platform-console-api.service';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { consoleError } from './console-error';

interface School {
  id: string;
  name: string;
}
interface Report {
  schools: School[];
  unavailable: School[];
  collections: string | null;
  refunds: string | null;
  net: string | null;
  count: number;
  next: string | null;
  entries: {
    key: string;
    school: School;
    reference: string;
    kind: string;
    status: string;
    at: string;
    amount: string;
  }[];
}
const isoDay = (date: Date) => date.toISOString().slice(0, 10);

@Component({
  selector: 'app-ledger-report',
  imports: [CurrencyPipe, DatePipe, FormsModule, RouterLink],
  templateUrl: './ledger-report.html',
  styleUrl: './ledger-report.scss',
})
export class LedgerReport implements OnInit {
  private api = inject(PlatformConsoleApiService);
  private filters: Record<string, string> = {};
  private history: (string | null)[] = [null];
  readonly report = signal<Report | null>(null);
  readonly schools = signal<School[]>([]);
  readonly busy = signal(false);
  readonly error = signal('');
  page = 1;
  form = {
    from: isoDay(new Date(Date.now() - 29 * 86400000)),
    to: isoDay(new Date()),
    schoolId: '',
    kind: '',
    status: '',
    search: '',
  };
  ngOnInit() {
    void this.apply();
  }
  async apply() {
    if (this.busy()) return;
    this.filters = Object.fromEntries(Object.entries(this.form).filter(([, v]) => v.trim()));
    this.history = [null];
    this.page = 1;
    await this.load();
  }
  async move(forward: boolean) {
    const next = this.report()?.next;
    if (this.busy() || (forward ? !next : this.page === 1)) return;
    if (forward) {
      this.history[this.page] = next!;
      this.page++;
    } else this.page--;
    await this.load();
  }
  async load() {
    this.busy.set(true);
    this.error.set('');
    this.report.set(null);
    try {
      const before = this.history[this.page - 1];
      const params = before ? { ...this.filters, before } : this.filters;
      const data = await firstValueFrom(
        this.api.get<Report>('/console/finance/ledger', { params }),
      );
      this.schools.set(data.schools);
      this.report.set(data);
    } catch (e) {
      this.error.set(consoleError(e));
    } finally {
      this.busy.set(false);
    }
  }
}

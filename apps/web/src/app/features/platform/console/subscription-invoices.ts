import { PlatformConsoleApiService } from '../services/platform-console-api.service';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { consoleError } from './console-error';

interface Invoice {
  id: string;
  invoiceNumber: string;
  school: string;
  amount: string;
  received: string;
  balance: string;
  status: string;
  issuedAt: string;
  dueAt: string;
  canRecord: boolean;
  receipts: { id: string; amount: string; reference: string | null; receivedAt: string }[];
}
interface Register {
  items: Invoice[];
  total: number;
  subscriptions: { id: string; quotedPrice: string | null; school: { name: string } }[];
}
const api = '/console/subscription-invoices';
const today = () => new Date().toISOString().slice(0, 10);

@Component({
  selector: 'app-subscription-invoices',
  imports: [FormsModule, RouterLink, CurrencyPipe, DatePipe],
  templateUrl: './subscription-invoices.html',
  styleUrl: './subscription-invoices.scss',
})
export class SubscriptionInvoices implements OnInit {
  private api = inject(PlatformConsoleApiService);
  readonly data = signal<Register | null>(null);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly today = today;
  search = '';
  private applied = '';
  page = 1;
  issueOpen = false;
  selected: Invoice | null = null;
  issue = { subscriptionId: '', invoiceNumber: '', amount: '', dueDate: today() };
  receipt = { reference: '', amount: '', receivedDate: today() };
  ngOnInit() {
    void this.load();
  }
  async load(page = this.page, search = this.applied) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    try {
      const data = await firstValueFrom(
        this.api.get<Register>(api, { params: { page: String(page), search } }),
      );
      this.data.set(data);
      this.page = page;
      this.applied = search;
      this.selected = null;
    } catch (e) {
      this.error.set(consoleError(e));
    } finally {
      this.busy.set(false);
    }
  }
  selectSchool(id: string) {
    this.issue.amount = this.data()?.subscriptions.find((s) => s.id === id)?.quotedPrice ?? '';
  }
  selectInvoice(i: Invoice) {
    this.issueOpen = false;
    this.selected = i;
    this.message.set('');
    this.error.set('');
    this.receipt = { reference: '', amount: i.balance, receivedDate: today() };
  }
  async save(mode: 'issue' | 'receipt') {
    if (this.busy() || (mode === 'receipt' && !this.selected)) return;
    this.busy.set(true);
    this.error.set('');
    this.message.set('');
    try {
      if (mode === 'issue') {
        await firstValueFrom(this.api.post(api, this.issue));
        this.search = this.issue.invoiceNumber.trim();
        this.issueOpen = false;
        this.issue = { subscriptionId: '', invoiceNumber: '', amount: '', dueDate: today() };
        this.message.set('Invoice issued.');
      } else {
        await firstValueFrom(this.api.post(api + '/' + this.selected!.id + '/receipts', this.receipt));
        this.search = this.selected!.invoiceNumber;
        this.selected = null;
        this.message.set('Incoming receipt recorded.');
      }
    } catch (e) {
      this.error.set(consoleError(e));
      return;
    } finally {
      this.busy.set(false);
    }
    await this.load(1, this.search);
  }
}

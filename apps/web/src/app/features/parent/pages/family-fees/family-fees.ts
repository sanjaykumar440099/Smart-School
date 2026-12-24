import { Component, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ParentPortalService } from '../../services/parent-portal.service';
interface FamilyLedger {
  gateway: boolean;
  year: string;
  today: string;
  months: string[];
  students: {
    id: string;
    rows: {
      period: string;
      name: string;
      original: number;
      discount: number;
      paid: number;
      journey?: { bus: string; route: string; stop: string };
    }[];
  }[];
  receipts: {
    id: string;
    number: number;
    studentId: string;
    amount: number;
    available: number;
    receivedAt: string;
  }[];
  orders: { id: string; studentId: string; status: string; url: string; amount: number }[];
}
@Component({
  selector: 'family-fees',
  imports: [FormsModule],
  templateUrl: './family-fees.html',
  styleUrl: './family-fees.scss',
})
export class FamilyFees {
  studentId = input.required<string>();
  api = inject(ParentPortalService);
  busy = signal(false);
  error = signal(false);
  data = signal<FamilyLedger | null>(null);
  hi = false;
  amount = '';
  chosen: string[] = [];
  key = crypto.randomUUID();
  t(a: string, b: string) {
    return this.hi ? b : a;
  }
  cash(n: number) {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(n / 100);
  }
  get rows() {
    return this.data()?.students.find((p) => p.id === this.studentId())?.rows ?? [];
  }
  get due() {
    return this.rows.reduce((n, x) => n + x.original - x.discount - x.paid, 0);
  }
  get receipts() {
    return this.data()?.receipts.filter((r) => r.studentId === this.studentId()) ?? [];
  }
  get orders() {
    return this.data()?.orders.filter((o) => o.studentId === this.studentId()) ?? [];
  }
  ngOnChanges() {
    this.amount = '';
    this.chosen = [];
    this.key = crypto.randomUUID();
    void this.run();
  }
  async run(action?: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(false);
    try {
      await action?.();
      this.data.set(await firstValueFrom(this.api.get<FamilyLedger>('/fees/ledger')));
    } catch {
      this.error.set(true);
    } finally {
      this.busy.set(false);
    }
  }
  order() {
    const d = this.data();
    if (!d || !/^\d+(\.\d{1,2})?$/.test(this.amount) || Number(this.amount) <= 0) {
      this.error.set(true);
      return;
    }
    const body = {
      year: d.year,
      student: this.studentId(),
      months: this.chosen,
      date: d.today,
      method: 'ONLINE',
      scope: 'ALL',
      key: this.key,
      amount: Math.round(Number(this.amount) * 100),
    };
    void this.run(async () => {
      await firstValueFrom(this.api.post('/fees/ledger/orders', body));
    });
  }
  verify(id: string) {
    void this.run(async () => {
      await firstValueFrom(this.api.post('/fees/ledger/orders/' + id + '/check', {}));
    });
  }
  download(id: string) {
    void this.run(async () => {
      const file = await firstValueFrom(
        this.api.getBlob('/fees/ledger/receipts/' + id + '?lang=' + this.t('en', 'hi')),
      );
      const a = document.createElement('a');
      a.href = URL.createObjectURL(file);
      a.download = 'fee-receipt.pdf';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    });
  }
  renew() {
    this.key = crypto.randomUUID();
  }
}

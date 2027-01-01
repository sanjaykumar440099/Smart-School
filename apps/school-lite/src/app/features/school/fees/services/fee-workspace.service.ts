import {SchoolDashboardService} from '../../services/school-dashboard.service';
import { Injectable, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom,catchError,of } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { FeesService } from '../../services/fees.service';
import {
  type Ledger,
  type Item,
  type Person,
  type Head,
  type Preview,
  paise,
  total,
} from '../models/ledger';
@Injectable()
export class FeeWorkspace {
  private readonly context=inject(SchoolDashboardService);
  api = inject(FeesService);
  private locale = inject(TranslateService);
  route = inject(ActivatedRoute);
  tool: string = this.route.snapshot.data['fee'];
  data = signal<Ledger | null>(null);
  busy = signal(false);
  alert = signal('');
  saved = signal('');
  t(en: string, hi: string) {
    return this.locale.getCurrentLang() === 'hi' ? hi : en;
  }
  total = total;
  cash(n: number) {
    return new Intl.NumberFormat('en-IN', {
      currency: 'INR',
      style: 'currency',
      minimumFractionDigits: 0,
    }).format(n / 100);
  }
  month(m: string) {
    return new Date(m + '-01').toLocaleDateString(this.t('en-IN', 'hi-IN'), {
      month: 'short',
      year: '2-digit',
    });
  }
  year = this.route.snapshot.queryParamMap.get('year') || '';
  grade = '';
  section = '';
  search = '';
  selected = this.route.snapshot.queryParamMap.get('student') || '';
  selectedMonths: string[] = [];
  effective = '';
  heads: Head[] = [];
  source = '';
  planReviewed=signal(false);
  planPreview = signal<{ name: string; total: number }[]>([]);
  discountPreview = signal<{ period: string; parts: Item[] }[]>([]);
  discount = {
    kind: 'FIXED',
    scope: 'ACADEMIC',
    components: [] as string[],
    value: '',
    reason: '',
  };
  amount = '';
  method = 'CASH';
  scope = 'ALL';
  reference = '';
  note = '';
  date = '';
  key: string = crypto.randomUUID();
  preview = signal<Preview | null>(null);
  qr = signal<{ id: string; url: string; qr: string } | null>(null);
  size = 'A4';
  settings = { enabled: false, dueDay: 10, before: 3, after: 5 };
  status = '';
  kind = '';
  period = '';
  detail = '';
  checked = new Set<string>();
  report = 'summary';
  from = '';
  to = '';
  routeName = '';
  mode = '';
  get sections() {
    return (
      this.data()?.classes.find((c) => c.id === this.grade)?.sections ?? []
    );
  }
  get filtered() {
    const q = this.search.trim().toLowerCase();
    return (
      this.data()?.students.filter(
        (s) =>
          (!this.grade || this.grade === s.classId) &&
          (!this.section || this.section === s.sectionId) &&
          [s.name, s.admission, s.roll, s.parent?.phone]
            .join(' ')
            .toLowerCase()
            .includes(q),
      ) ?? []
    );
  }
  get person() {
    return this.selected
      ? this.filtered.find((s) => s.id === this.selected)
      : undefined;
  }
  get rows() {
    return this.person?.rows ?? [];
  }
  get receipts() {
    return (
      this.data()?.receipts.filter((r) => r.studentId === this.selected) ?? []
    );
  }
  get credit() {
    return this.receipts.reduce((n, x) => n + x.available, 0);
  }
  get hasBus() {
    return this.rows.some((x) => x.scope === 'TRANSPORT');
  }
  get headsForStudent() {
    return [...new Set(this.rows.map((r) => r.name))];
  }
  get displayed() {
    return this.rows.filter(
      (x) =>
        !this.selectedMonths.length || this.selectedMonths.includes(x.period),
    );
  }
  get current() {
    return this.date.slice(0, 7);
  }
  dueNow(rows: Item[]) {
    return total(
      rows.filter((x) => x.period <= (this.data()?.today ?? '').slice(0, 7)),
    );
  }
  byMonth(p: Person, m: string) {
    return p.rows.filter((x) => x.period === m);
  }
  label(rows: Item[]) {
    if (!rows.length) return '';
    if (!total(rows, 'net')) return 'waived';
    if (!total(rows)) return rows[0].period > this.current ? 'advance' : 'paid';
    if (total(rows, 'paid')) return 'partial';
    return rows[0].dueDate < (this.data()?.today ?? '')
      ? 'overdue'
      : 'upcoming';
  }
  get register() {
    return this.filtered.filter((p) => {
      const rows = p.rows.filter(
        (r) => !this.period || r.period === this.period,
      );
      return (
        (!this.status ||
          this.data()?.months.some(
            (m) =>
              this.label(rows.filter((x) => x.period === m)) === this.status,
          )) &&
        (!this.kind ||
          (this.kind === 'yes'
            ? rows.some((x) => x.scope === 'TRANSPORT')
            : this.kind === 'no'
              ? !rows.some((x) => x.scope === 'TRANSPORT')
              : rows.some((x) => x.scope === this.kind && total([x]) > 0)))
      );
    });
  }
  async run(fn: () => Promise<void>) {
    if (this.busy()) return;
    this.busy.set(true);
    this.alert.set('');
    this.saved.set('');
    try {
      await fn();
    } catch (e) {
      const msg = e instanceof HttpErrorResponse ? e.error?.message : '';
      this.alert.set(
        this.t(
          String(msg || 'Check the details and try again.'),
          'जानकारी जाँचें और पुनः प्रयास करें।',
        ),
      );
    } finally {
      this.busy.set(false);
    }
  }
  post<T>(path: string, b: unknown) {
    return firstValueFrom(this.api.post<T>('/fees/ledger/' + path, b));
  }
  async load() {
    if(!this.year && this.context.scopeKey()){
      const years=await firstValueFrom(this.context.academicYears().pipe(catchError(()=>of(null))));
      if(years?.length===0){
        this.data.set(null);
        this.alert.set(this.t('Create an academic year before setting up fees.', 'शुल्क निर्धारित करने से पहले शैक्षणिक वर्ष बनाएँ।'));
        return;
      }
      if(years) this.year=this.context.preferredYear(years);
    }
    const d = await firstValueFrom(
      this.api.get<Ledger>(
        '/fees/ledger' + (this.year ? '?year=' + this.year : ''),
      ),
    );
    this.year = d.year;
    this.date = d.today;
    this.effective = d.months[0];
    this.data.set(d);
    this.period = '';
    if (d.settings) this.settings = d.settings;
    if (!this.heads.length) this.add();
  }
  restart() {
    this.year = this.year || '';
    this.selected = '';
    this.section = '';
    this.grade = '';
    this.heads = [];
    this.reset();
    void this.run(() => this.load());
  }
  reset() {
    this.checked.clear();
    this.note = '';
    this.planReviewed.set(false);this.planPreview.set([]);
    this.discountPreview.set([]);
    this.selectedMonths = [];
    this.detail = '';
    this.amount = '';
    this.scope = 'ALL';
    this.reference = '';
    this.discount = {
      kind: 'FIXED',
      scope: 'ACADEMIC',
      components: [],
      value: '',
      reason: '',
    };
    this.invalidate();
  }
  invalidate() {
    this.preview.set(null);
    this.qr.set(null);
    this.key = crypto.randomUUID();
  }
  add() {
    this.heads.push({
      name: '',
      amount: 0,
      frequency: 'MONTHLY',
      audience: 'ALL',
      months: [...(this.data()?.months ?? [])],
    });
    this.planReviewed.set(false);this.planPreview.set([]);
  }
  copy() {
    const p = this.data()?.plans.find((x) => x.classId === this.source);
    if (p)
      this.heads = p.components.map((h) => ({
        ...h,
        amount: h.amount / 100,
        months: [...h.months],
      }));
    this.planReviewed.set(false);this.planPreview.set([]);
  }
  toggle(list: string[], id: string) {
    if (list.includes(id)) list.splice(list.indexOf(id), 1);
    else list.push(id);
    this.invalidate();
    this.discountPreview.set([]);
    this.planReviewed.set(false);this.planPreview.set([]);
  }
  get allocationTotal() {
    return this.planPreview().reduce((n, r) => n + r.total, 0);
  }
  setup(save = false) {
    void this.run(async () => {
      const result = await this.post<{ name: string; total: number }[]>(
        'setup/' + (save ? 'save' : 'preview'),
        {
          year: this.year,
          classId: this.grade,
          sectionId: this.section || undefined,
          effective: this.effective,
          heads: this.heads.map((h) => ({ ...h, amount: paise(h.amount) })),
        },
      );
      if (save) {
        this.planReviewed.set(false);this.planPreview.set([]);
        await this.load();
        this.saved.set(this.t('Fees allocated', 'शुल्क आवंटित'));
      } else {
        this.planReviewed.set(true);this.planPreview.set(result);
        if (!result.length)
          this.alert.set(
            this.t('No current students. Save to apply on admission.', 'अभी कोई विद्यार्थी नहीं है। नए प्रवेश पर लागू करने के लिए सहेजें।'),
          );
      }
    });
  }
  concession(save = false) {
    void this.run(async () => {
      const d = this.discount;
      const result = await this.post<{ period: string; parts: Item[] }[]>(
        'discount/' + (save ? 'save' : 'preview'),
        {
          ...d,
          year: this.year,
          student: this.selected,
          months: this.selectedMonths,
          value: ['REMOVE', 'WAIVE'].includes(d.kind) ? 0 : paise(d.value),
        },
      );
      if (save) {
        await this.load();
        this.reset();
        this.saved.set(this.t('Discount saved', 'छूट सहेजी गई'));
      } else this.discountPreview.set(result);
    });
  }
  get online() {
    return ['ONLINE', 'UPI'].includes(this.method);
  }
  pay(step: string) {
    void this.run(async () => {
      const body = {
        student: this.selected,
        year: this.year,
        scope: this.scope,
        months: this.selectedMonths,
        method: this.method,
        key: this.key,
        amount: paise(this.amount),
        date: this.date,
        reference:
          this.method === 'CASH' || this.online
            ? undefined
            : this.reference || undefined,
        note: this.note,
      };
      const pending =
        'school-fees:' +
        location.hostname +
        ':' +
        body.year +
        ':' +
        body.student;
      const token = await crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(JSON.stringify({ ...body, key: undefined })),
      );
      const fingerprint = Array.from(new Uint8Array(token)).join('-');
      const last = sessionStorage.getItem(pending)?.split(':');
      if (step !== 'preview' && last?.[0] === fingerprint && last[1])
        body.key = last[1];
      if (step === 'preview') {
        this.preview.set(await this.post<Preview>('collect/preview', body));
        return;
      }
      sessionStorage.setItem(pending, fingerprint + ':' + body.key);
      if (this.online) {
        this.qr.set(
          await this.post<{ id: string; qr: string; url: string }>(
            'orders',
            body,
          ),
        );
        return;
      }
      const r = await this.post<{ id: string; number: number }>(
        'collect/save',
        body,
      );
      sessionStorage.removeItem(pending);
      this.reset();
      this.saved.set(this.t('Receipt', 'रसीद') + ' #' + r.number);
      await this.load();
      if (step === 'print') await this.pdf(r.id, true);
    });
  }
  check(id: string) {
    void this.run(async () => {
      const result = await this.post<{ status: string }>(
        'orders/' + id + '/check',
        {},
      );
      this.saved.set(result.status);
      if (result.status === 'SUCCESSFUL') this.reset();
      await this.load();
    });
  }
  async pdf(id: string, show = false) {
    const blob = await firstValueFrom(
      this.api.getBlob(
        '/fees/ledger/receipts/' +
          id +
          '?lang=' +
          this.t('en', 'hi') +
          '&size=' +
          this.size,
      ),
    );
    const url = URL.createObjectURL(blob);
    if (show) {
      const frame = document.createElement('iframe');
      frame.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0';
      frame.onload = () => frame.contentWindow?.print();
      document.body.appendChild(frame);
      frame.src = url;
      setTimeout(() => frame.remove(), 120000);
    } else {
      const link = document.createElement('a');
      link.href = url;
      link.download = 'receipt-' + id + '.pdf';
      link.click();
    }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  }
  remind(ids: string[]) {
    void this.run(async () => {
      const result = await this.post<{ sent: number }>('reminders', {
        year: this.year,
        students: ids,
      });
      this.saved.set(
        this.t('In-app reminders sent', 'ऐप अनुस्मारक भेजे') + ' · ' + result.sent,
      );
    });
  }
  savePrefs() {
    void this.run(async () => {
      await this.post('settings', this.settings);
      this.saved.set(this.t('Saved', 'सहेजा गया'));
    });
  }
  print() {
    window.print();
  }
  async excel(table: HTMLElement) {
    const { default: write } = await import('write-excel-file');
    const rows = Array.from(table.querySelectorAll('tr')).map((tr) =>
      Array.from(tr.querySelectorAll('th,td')).map((c) => ({
        type: String,
        value: (c.textContent ?? '').trim(),
      })),
    );
    await write(rows, { fileName: 'fees.xlsx' });
  }
}

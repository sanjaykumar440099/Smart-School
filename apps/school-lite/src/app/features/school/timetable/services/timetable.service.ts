import { inject, Injectable, signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom, timeout } from 'rxjs';
import { ApiClientService } from '../../../../core/http/api-client.service';
import { Catalog, Plan, Entry, short, overlap } from '../models/schedule';
@Injectable()
export class TimetableService extends ApiClientService {
  protected apiRoot = '/api/v1/school/schedule';
  t = inject(TranslateService);
  data = signal<Catalog | null>(null);
  busy = signal(false);
  message = signal('');
  error = signal(false);
  async read<T>(p: string) {
    return firstValueFrom(this.get<T>(p).pipe(timeout(30000)));
  }
  async reload() {
    this.data.set(await this.read<Catalog>('catalog'));
  }
  async run(fn: () => Promise<void>, success = '') {
    if (this.busy()) return;
    this.busy.set(true);
    this.message.set('');
    this.error.set(false);
    try {
      await fn();
      this.message.set(success);
    } catch (e) {
      const err = e as { status: number; error: { message: string } };
      this.error.set(true);
      const msg = String(err.error?.message);
      this.message.set(
        msg.includes('Teacher overlap')
          ? 'teacherConflict'
          : msg.includes('Room overlap')
            ? 'roomConflict'
            : msg.includes('version')
              ? 'versionConflict'
              : msg.includes('Routine in use')
                ? 'locked'
                : msg.includes('holiday')
                  ? 'holiday'
                  : err.status === 403
                    ? 'denied'
                    : err.status === 409
                      ? 'conflict'
                      : err.status === 400
                        ? 'invalid'
                        : 'failed',
      );
    } finally {
      this.busy.set(false);
    }
  }
  async save<T>(path: string, body: unknown = {}, method = 'POST') {
    return firstValueFrom(
      (method === 'DELETE'
        ? this.delete<T>(path)
        : method === 'PUT'
          ? this.put<T>(path, body)
          : this.post<T>(path, body)
      ).pipe(timeout(35000)),
    );
  }
  staff(id?: string) {
    const s = this.data()?.staff.find((x) => x.id === id);
    return s ? s.firstName + ' ' + s.lastName : '—';
  }
  section(id: string) {
    const x = this.data()?.sections.find((s) => s.id === id);
    return x ? x.schoolClass.name + ' · ' + x.name : '—';
  }
  mapping(id?: string) {
    return this.data()?.assignments.find((a) => a.id === id);
  }
  mapped(plan: Plan) {
    return this.data()!.assignments.filter(
      (a) =>
        a.sectionId === plan.sectionId &&
        a.academicYearId === this.data()!.routines.find((r) => r.id === plan.routineId)?.academicYearId,
    );
  }
  routine(id: string) {
    return this.data()!.routines.find((r) => r.id === id)!;
  }
  period(plan: Plan, e: Entry) {
    return this.routine(plan.routineId).periods.find((p) => p.id === e.periodId)!;
  }
  bookings(plan: Plan) {
    return this.data()!
      .plans.filter(
        (p) =>
          p.id !== plan.id &&
          p.sectionId !== plan.sectionId &&
          p.status === 'PUBLISHED' &&
          short(p.effectiveFrom) <= short(plan.effectiveTo) &&
          short(plan.effectiveTo) >= short(p.effectiveFrom),
      )
      .flatMap((p) =>
        p.entries.map((e) => ({
          entry: e,
          period: this.period(p, e),
          staff: this.mapping(e.assignmentId)?.staffMemberId,
          section: p.sectionId,
        })),
      );
  }
  text(key: string) {
    return this.t.instant('tt.' + key);
  }
  print() {
    window.print();
  }
  excel(rows: (string | number)[][]) {
    const esc = (s: string | number) =>
      String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    const xml =
      '<?xml version="1.0"?><?mso-application progid="Excel.Sheet"?><Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet"><Worksheet ss:Name="Schedule"><Table>' +
      rows
        .map(
          (row) =>
            '<Row>' +
            row.map((v) => '<Cell><Data ss:Type="String">' + esc(v) + '</Data></Cell>').join('') +
            '</Row>',
        )
        .join('') +
      '</Table></Worksheet></Workbook>';
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([xml], { type: 'application/vnd.ms-excel' }));
    a.download = 'timetable.xml';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
}

import {SchoolDashboardService} from '../../../services/school-dashboard.service';
import { confirmAction } from '../../../../../../../../web/src/app/core/feedback/admin-alerts';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { FormsModule } from '@angular/forms';
import { TimetableService } from '../../services/timetable.service';
import { DatePickerComponent } from '../../../students/date-picker/date-picker.component';
import { Period, Plan, Entry, Mapping, short, lesson, daySlots, overlap } from '../../models/schedule';
@Component({
  selector: 'tt-class-timetable',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TranslatePipe, FormsModule, DatePickerComponent],
  templateUrl: './class-timetable.page.html',
  styleUrl: './class-timetable.page.scss',
})
export class ClassTimetablePage {
  private readonly yearContext=inject(SchoolDashboardService);
  api = inject(TimetableService);
  route = inject(ActivatedRoute);
  mode = this.route.snapshot.routeConfig?.path;
  get db() {
    return this.api.data()!;
  }
  year = '';
  schoolClass = '';
  section = '';
  routineId = '';
  planId = '';
  name = '';
  from = '';
  to = '';
  preview = false;
  review = false;
  valid = false;
  source = 1;
  target = 2;
  limit = 0;
  daily = 0;
  reason = '';
  subject = '';
  mapping = '';
  room = '';
  notes = '';
  cell?: { day: number; p: Period; e?: Entry };
  pending: Entry[] = [];
  short = short;
  lesson = lesson;
  ngOnInit() {
    this.year = this.yearContext.preferredYear(this.db.years);
    this.schoolClass = this.classes[0]?.id || '';
    this.changeClass();
  }
  get classes() {
    return [...new Map(this.db.sections.map((s) => [s.schoolClass.id, s.schoolClass])).values()];
  }
  get sections() {
    return this.db.sections.filter((s) => s.schoolClass.id === this.schoolClass);
  }
  get routines() {
    return this.db.routines.filter((r) => r.academicYearId === this.year);
  }
  get routine() {
    return this.routines.find((r) => r.id === this.routineId);
  }
  get plans() {
    return this.db.plans.filter(
      (p) => p.sectionId === this.section && this.routines.some((r) => r.id === p.routineId),
    );
  }
  get plan() {
    return this.plans.find((p) => p.id === this.planId);
  }
  get draft() {
    return this.plan?.status === 'DRAFT' && !this.preview && this.mode !== 'reports';
  }
  get days() {
    return this.routine?.workingDays || [];
  }
  slots(d: number) {
    return this.routine ? daySlots(this.routine, d) : [];
  }
  get lines() {
    return Array.from({ length: Math.max(0, ...this.days.map((d) => this.slots(d).length)) }, (_, i) => i);
  }
  get entries() {
    return [...(this.plan?.entries || []), ...this.pending];
  }
  get required() {
    return this.days.flatMap((day) =>
      this.slots(day)
        .filter((p) => p.type === 'TEACHING')
        .map((p) => ({ day, p })),
    );
  }
  get empty() {
    return this.required.filter((x) => !this.entry(x.day, x.p));
  }
  entry(d: number, p: Period) {
    return this.entries.find((e) => e.dayOfWeek === d && e.periodId === p.id);
  }
  get choices() {
    return this.plan ? this.api.mapped(this.plan) : [];
  }
  get subjects() {
    return [...new Map(this.choices.map((a) => [a.subjectId, a.subject])).values()];
  }
  get rooms() {
    return [...new Set(this.db.plans.flatMap((p) => p.entries.map((e) => e.room)).filter(Boolean))];
  }
  private cache?: { plan: Plan; rows: ReturnType<TimetableService['bookings']> };
  get bookings() {
    const plan = this.plan;
    if (!plan) return [];
    if (this.cache?.plan !== plan) this.cache = { plan, rows: this.api.bookings(plan) };
    return this.cache.rows;
  }
  get local() {
    return this.entries.map((e) => ({
      entry: e,
      staff: this.api.mapping(e.assignmentId)?.staffMemberId,
      period: this.api.period(this.plan!, e),
      section: this.section,
    }));
  }
  get loads() {
    const ids = new Set(this.local.map((x) => x.staff));
    return [...ids].map((id) => ({
      name: this.api.staff(id),
      count: [...this.bookings, ...this.local].filter((x) => x.staff === id).length,
    }));
  }
  changeClass() {
    this.section = this.sections[0]?.id || '';
    this.changeSection();
  }
  changeSection() {
    this.choose(
      (this.mode === 'reports' ? this.plans.find((p) => p.status === 'PUBLISHED') : this.plans[0])?.id || '',
    );
  }
  choose(id: string) {
    this.planId = id;
    this.routineId = this.plan?.routineId || this.routines[0]?.id || '';
    this.name = this.plan?.name || '';
    this.range();
    this.reset();
  }
  range() {
    this.from = short(this.plan?.effectiveFrom || this.routine?.effectiveFrom || '');
    this.to = short(this.plan?.effectiveTo || this.routine?.effectiveTo || '');
  }
  reset() {
    this.pending = [];
    this.review = false;
    this.valid = false;
    this.preview = false;
    this.reason = '';
    this.source = this.days[0];
    this.target = this.days[1];
  }
  create() {
    void this.api.run(async () => {
      const saved = await this.api.save<Plan>('timetables', {
        sectionId: this.section,
        routineId: this.routineId,
        name: this.name,
        effectiveFrom: this.from,
        effectiveTo: this.to,
      });
      await this.api.reload();
      this.choose(saved.id);
    }, 'saved');
  }
  open(d: number, p: Period, modal: HTMLDialogElement) {
    if (!this.draft || !lesson(p) || this.pending.length) return;
    const e = this.entry(d, p);
    this.cell = { day: d, p, e };
    this.subject = this.api.mapping(e?.assignmentId)?.subjectId || '';
    this.mapping = e?.assignmentId || '';
    this.room = e?.room || '';
    this.notes = e?.remarks || '';
    this.api.message.set('');
    modal.showModal();
  }
  get eligible() {
    return this.choices.filter((a) => a.subjectId === this.subject);
  }
  reasonFor(a: Mapping, day: number, p: Period, room = '', skip?: Entry) {
    const staff = this.db.staff.find((s) => s.id === a.staffMemberId);
    if (staff?.status !== 'ACTIVE') return 'unavailable';
    const busy = [...this.bookings, ...this.local].filter(
      (x) => x.entry !== skip && x.entry.dayOfWeek === day && overlap(x.period, p),
    );
    if (busy.some((x) => x.staff === a.staffMemberId)) return 'teacherConflict';
    if (room && busy.some((x) => x.entry.room?.trim().toLowerCase() === room.trim().toLowerCase()))
      return 'roomConflict';
    const dated = this.db.substitutions.some((c) => {
      if (
        c.substituteTeacherId !== a.staffMemberId ||
        short(c.date) < this.from ||
        short(c.date) > this.to ||
        (new Date(c.date).getUTCDay() || 7) !== day
      )
        return false;
      const other = this.db.plans.find(
        (t) =>
          t.status === 'PUBLISHED' &&
          t.sectionId !== this.section &&
          t.entries.some((e) => e.id === c.entryId),
      );
      return (
        !!other &&
        overlap(
          this.api.period(
            other,
            other.entries.find((e) => e.id === c.entryId)!,
          ),
          p,
        )
      );
    });
    if (dated) return 'teacherConflict';
    const loads = [...this.bookings, ...this.local].filter(
      (x) => x.entry !== skip && x.staff === a.staffMemberId,
    );
    if (
      (this.daily && loads.filter((x) => x.entry.dayOfWeek === day).length >= this.daily) ||
      (this.limit && loads.length >= this.limit)
    )
      return 'limit';
    return '';
  }
  isTeacher = (key: string) => key === 'teacherConflict';
  isRoom = (key: string) => key === 'roomConflict';
  get conflicts() {
    return this.local
      .map((x) =>
        this.reasonFor(
          this.api.mapping(x.entry.assignmentId)!,
          x.entry.dayOfWeek,
          x.period,
          x.entry.room,
          x.entry,
        ),
      )
      .filter(Boolean);
  }
  load(a: Mapping, day: number) {
    const b = [...this.bookings, ...this.local].filter((x) => x.staff === a.staffMemberId);
    return b.filter((x) => x.entry.dayOfWeek === day).length + ' / ' + b.length;
  }
  saveCell(modal: HTMLDialogElement, remove = false) {
    const { p, day, e } = this.cell!;
    void this.api.run(async () => {
      await this.api.save(
        e ? 'entries/' + e.id : 'timetables/' + this.planId + '/entries',
        remove
          ? {}
          : {
              periodId: p.id,
              dayOfWeek: day,
              assignmentId: this.mapping,
              room: this.room.trim() || undefined,
              remarks: this.notes.trim() || undefined,
            },
        remove ? 'DELETE' : e ? 'PUT' : 'POST',
      );
      await this.api.reload();
      modal.close();
      this.reset();
    }, 'saved');
  }
  suggest(copy = false) {
    this.pending = [];
    this.valid = false;
    this.review = false;
    const pool = this.bookings;
    const local = this.local;
    const workload = (id: string) => [...pool, ...local].filter((x) => x.staff === id).length;
    for (const { day, p } of this.empty) {
      if (copy && day !== this.target) continue;
      const src = copy ? this.slots(this.source)[p.displayOrder - 1] : undefined;
      const original = src && this.entry(this.source, src);
      if (copy && !original) continue;
      const options = this.choices
        .filter((a) => !copy || original?.assignmentId === a.id)
        .sort((a, b) => workload(a.staffMemberId) - workload(b.staffMemberId));
      const a = options.find((x) => !this.reasonFor(x, day, p, original?.room));
      if (!a) continue;
      const entry = { id: '', dayOfWeek: day, periodId: p.id, assignmentId: a.id, room: original?.room };
      this.pending.push(entry);
      local.push({ entry, staff: a.staffMemberId, period: p, section: this.section });
    }
    this.reason = this.empty.length ? 'unfilled' : '';
  }
  commit() {
    void this.api.run(async () => {
      if (this.pending.length)
        await this.api.save('timetables/' + this.planId + '/bulk-assign', {
          entries: this.pending.map(({ id, ...e }) => e),
        });
      await this.api.reload();
      this.reset();
    }, 'saved');
  }
  async action(op: string) {
    if (['publish', 'archive'].includes(op) && !(await confirmAction(this.api.text(op + 'Q')))) return;
    if (op === 'validate') {
      this.review = true;
      this.valid = false;
    }
    void this.api.run(
      async () => {
        const result = await this.api.save<Plan>('timetables/' + this.planId + '/' + op);
        if (op === 'validate') {
          this.valid = true;
          return;
        }
        await this.api.reload();
        this.choose(result.id);
      },
      op === 'validate' ? 'valid' : 'saved',
    );
  }
  export() {
    this.api.excel([
      ['day', 'period', 'start', 'end', 'subject', 'teacher', 'room'].map((k) => this.api.text(k)),
      ...this.days.flatMap((d) =>
        this.slots(d).map((p) => {
          const e = this.entry(d, p),
            a = this.api.mapping(e?.assignmentId);
          return [
            this.api.text('d' + d),
            p.name,
            p.startTime,
            p.endTime,
            a?.subject.name || '',
            this.api.staff(a?.staffMemberId),
            e?.room || '',
          ];
        }),
      ),
    ]);
  }
}

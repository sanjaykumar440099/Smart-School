import { confirmAction } from '../../../../../../../../web/src/app/core/feedback/admin-alerts';
import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { FormsModule } from '@angular/forms';
import { TimetableService } from '../../services/timetable.service';
import { DatePickerComponent } from '../../../students/date-picker/date-picker.component';
import { Week, Staff, Cover, short, localDate } from '../../models/schedule';
@Component({
  selector: 'tt-teacher-timetable',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TranslatePipe, FormsModule, DatePickerComponent],
  templateUrl: './teacher-timetable.page.html',
  styleUrl: './teacher-timetable.page.scss',
})
export class TeacherTimetablePage {
  api = inject(TimetableService);
  route = inject(ActivatedRoute);
  mode = this.route.snapshot.routeConfig?.path;
  get db() {
    return this.api.data()!;
  }
  teacher = '';
  date = localDate();
  week = signal<Week | null>(null);
  section = '';
  subject = '';
  start = '';
  end = '';
  available = signal<Staff[] | null>(null);
  entry = '';
  cover = '';
  reason = '';
  editing = '';
  short = short;
  ngOnInit() {
    this.teacher =
      this.db.staff.find((s) => this.db.assignments.some((a) => a.staffMemberId === s.id))?.id || '';
    this.section = this.db.sections[0]?.id;
    this.date = localDate(this.db.routines[0]?.timezone);
    if (this.view) this.load();
  }
  get view() {
    return ['teacher-timetable', 'teacher-workload'].includes(this.mode!);
  }
  load() {
    if (!this.date || !this.teacher) return;
    this.week.set(null);
    void this.api.run(async () =>
      this.week.set(await this.api.read<Week>('teachers/' + this.teacher + '/timetable?date=' + this.date)),
    );
  }
  get plan() {
    return this.db.plans.find(
      (x) =>
        x.sectionId === this.section &&
        x.status === 'PUBLISHED' &&
        short(x.effectiveFrom) <= this.date &&
        short(x.effectiveTo) >= this.date,
    );
  }
  get rows() {
    return (
      this.plan?.entries
        .filter((e) => e.dayOfWeek === (new Date(this.date).getUTCDay() || 7))
        .sort(
          (a, b) => this.api.period(this.plan!, a).displayOrder - this.api.period(this.plan!, b).displayOrder,
        ) || []
    );
  }
  get subjects() {
    return [
      ...new Map(
        this.db.assignments.filter((a) => a.sectionId === this.section).map((a) => [a.subjectId, a.subject]),
      ).values(),
    ];
  }
  get people() {
    return this.db.staff.filter((s) =>
      this.db.assignments.some(
        (a) => a.staffMemberId === s.id && a.sectionId === this.section && a.subjectId === this.subject,
      ),
    );
  }
  get original() {
    return this.api.mapping(this.rows.find((x) => x.id === this.entry)?.assignmentId)?.staffMemberId;
  }
  explain(s: Staff) {
    if (this.available()?.some((a) => a.id === s.id)) return 'available';
    if (
      this.db.holidays.some(
        (h) =>
          (!h.sectionId || h.sectionId === this.section) &&
          short(h.startDate) <= this.date &&
          short(h.endDate) >= this.date,
      )
    )
      return 'holiday';
    if (
      s.status !== 'ACTIVE' ||
      this.db.absences.some((a) => a.staffMemberId === s.id && short(a.attendanceDate) === this.date)
    )
      return 'absent';
    return 'busy';
  }
  reset() {
    this.available.set(null);
    this.entry = this.cover = this.editing = this.subject = this.reason = '';
  }
  check() {
    this.available.set(null);
    this.cover = '';
    void this.api.run(async () =>
      this.available.set(
        await this.api.read<Staff[]>(
          'teachers/available?' +
            new URLSearchParams({
              date: this.date,
              sectionId: this.section,
              subjectId: this.subject,
              startTime: this.start,
              endTime: this.end,
            }),
        ),
      ),
    );
  }
  choose() {
    this.available.set(null);
    const e = this.rows.find((x) => x.id === this.entry);
    if (!e) return;
    const p = this.api.period(this.plan!, e);
    this.start = p.startTime;
    this.end = p.endTime;
    this.subject = this.api.mapping(e.assignmentId)!.subjectId;
    this.check();
  }
  describe(id: string) {
    const t = this.db.plans.find((t) => t.entries.some((e) => e.id === id));
    if (!t) return '';
    const e = t.entries.find((e) => e.id === id)!;
    return (
      this.api.section(t.sectionId) +
      ' · ' +
      this.api.period(t, e).startTime +
      ' · ' +
      this.api.mapping(e.assignmentId)?.subject.name
    );
  }
  change(c: Cover) {
    this.section = this.db.plans.find((t) => t.entries.some((e) => e.id === c.entryId))!.sectionId;
    this.entry = c.entryId;
    this.date = short(c.date);
    this.editing = c.id;
    this.reason = c.reason;
    this.choose();
  }
  async save(remove = '') {
    if (remove && !(await confirmAction(this.api.text('removeQ')))) return;
    void this.api.run(async () => {
      const id = remove || this.editing;
      await this.api.save(
        'substitutions' + (id ? '/' + id : ''),
        remove
          ? {}
          : { entryId: this.entry, substituteTeacherId: this.cover, reason: this.reason, date: this.date },
        remove ? 'DELETE' : id ? 'PUT' : 'POST',
      );
      await this.api.reload();
      this.reset();
    }, 'saved');
  }
  export(w: Week) {
    this.api.excel([
      ['day', 'total', 'min'].map((k) => this.api.text(k)),
      ...w.days.map((x) => [x.date, x.teachingPeriods, x.teachingMinutes]),
    ]);
  }
}

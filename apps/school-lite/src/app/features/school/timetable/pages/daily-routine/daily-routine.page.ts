import {SchoolDashboardService} from '../../../services/school-dashboard.service';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { FormsModule } from '@angular/forms';
import { TimetableService } from '../../services/timetable.service';
import { DatePickerComponent } from '../../../students/date-picker/date-picker.component';
import { Routine, Period, after, short, weekdays, kinds, daySlots } from '../../models/schedule';
@Component({
  selector: 'tt-daily-routine',
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [TranslatePipe, FormsModule, DatePickerComponent],
  templateUrl: './daily-routine.page.html',
  styleUrl: './daily-routine.page.scss',
})
export class DailyRoutinePage {
  private readonly yearContext=inject(SchoolDashboardService);
  api = inject(TimetableService);
  route = inject(ActivatedRoute);
  mode = this.route.snapshot.routeConfig?.path;
  get db() {
    return this.api.data()!;
  }
  isTeaching = (p: Period) => p.type === 'TEACHING';
  days = weekdays;
  types = kinds;
  form!: Routine;
  day = 0;
  count = 0;
  duration = 0;
  shift = '';
  preview = false;
  ngOnInit() {
    this.select(this.mode === 'manage-periods' ? this.db.routines[0]?.id : '');
  }
  select(id = '') {
    const old = this.db.routines.find((x) => x.id === id);
    this.day = 0;
    this.shift = '';
    this.form = old
      ? structuredClone(old)
      : {
          id: '',
          name: '',
          academicYearId: '',
          startTime: '',
          endTime: '',
          timezone: this.db.routines[0]?.timezone || 'Asia/Kolkata',
          workingDays: [],
          effectiveFrom: '',
          effectiveTo: '',
          periods: [],
        };
    if (!old) this.year(this.yearContext.preferredYear(this.db.years));
    else {
      this.form.effectiveFrom = short(old.effectiveFrom);
      this.form.effectiveTo = short(old.effectiveTo);
      const [name, ...parts] = old.name.split(' · ');
      this.form.name = name;
      this.shift = parts.join(' · ');
    }
    this.count = this.slots.filter((p) => p.type === 'TEACHING').length;
    this.duration = 0;
  }
  year(id: string) {
    const y = this.db.years.find((x) => x.id === id);
    if (y)
      Object.assign(this.form, {
        academicYearId: id,
        effectiveFrom: short(y.startDate),
        effectiveTo: short(y.endDate),
      });
  }
  get locked() {
    return this.db.plans.some((p) => p.routineId === this.form.id);
  }
  get slots() {
    return this.form.periods
      .filter((p) => (p.dayOfWeek || 0) === this.day)
      .sort((a, b) => a.displayOrder - b.displayOrder);
  }
  toggle(day: number) {
    const a = this.form.workingDays;
    if (a.includes(day)) {
      if (this.form.periods.some((p) => p.dayOfWeek === day)) return;
      this.form.workingDays = a.filter((d) => d !== day);
    } else this.form.workingDays = [...a, day].sort();
  }
  add(type: string) {
    const startTime = this.slots.at(-1)?.endTime || this.form.startTime;
    const displayOrder = this.slots.length + 1;
    if (type === 'TEACHING' && this.count <= this.slots.filter(this.isTeaching).length) this.count++;
    this.form.periods.push({
      id: '',
      type,
      displayOrder,
      name: this.api.text(type) + ' ' + displayOrder,
      startTime,
      endTime: this.duration ? after(startTime, this.duration) : '',
      dayOfWeek: this.day || undefined,
    });
  }
  move(i: number, n: number) {
    const a = this.slots;
    [a[i], a[i + n]] = [a[i + n], a[i]];
    a.forEach((p, j) => (p.displayOrder = j + 1));
  }
  remove(p: Period) {
    this.form.periods = this.form.periods.filter((x) => x !== p);
    this.slots.forEach((x, i) => (x.displayOrder = i + 1));
    this.count = this.slots.filter(this.isTeaching).length;
  }
  calculate() {
    if (
      !this.form.startTime ||
      this.count < 1 ||
      this.count > 50 ||
      !Number.isInteger(this.count) ||
      this.duration <= 0 ||
      this.duration > 720 ||
      !Number.isInteger(this.duration)
    )
      return this.warn();
    const teaching = this.slots.filter((p) => p.type === 'TEACHING');
    if (teaching.length > this.count) return this.warn();
    for (let i = teaching.length; i < this.count; i++) this.add('TEACHING');
    let start = this.form.startTime;
    for (const p of this.slots) {
      const span =
        p.type === 'TEACHING'
          ? this.duration
          : (Date.parse('2000-01-01T' + p.endTime) - Date.parse('2000-01-01T' + p.startTime)) / 60000;
      if (!span || span < 0) return this.warn();
      p.startTime = start;
      p.endTime = after(start, span);
      start = p.endTime;
    }
    if (!start || start > this.form.endTime) this.warn();
    else this.api.message.set('');
  }
  warn() {
    this.api.error.set(true);
    this.api.message.set('invalid');
  }
  save() {
    const {
      id,
      name,
      workingDays,
      academicYearId,
      effectiveFrom,
      effectiveTo,
      startTime,
      endTime,
      timezone,
      periods,
    } = this.form;
    if (
      !name.trim() ||
      !workingDays.length ||
      !periods.length ||
      !startTime ||
      !endTime ||
      workingDays.some((d) => !daySlots(this.form, d).length)
    )
      return this.warn();
    void this.api.run(async () => {
      const saved = await this.api.save<Routine>('routine-bundle', {
        id: id || undefined,
        name: name.trim() + (this.shift.trim() ? ' · ' + this.shift.trim() : ''),
        workingDays,
        academicYearId,
        effectiveFrom,
        effectiveTo,
        startTime,
        endTime,
        timezone,
        periods: periods.map(({ name, type, displayOrder, startTime, endTime, dayOfWeek }) => ({
          name,
          type,
          displayOrder,
          startTime,
          endTime,
          dayOfWeek: dayOfWeek || undefined,
        })),
      });
      await this.api.reload();
      this.select(saved.id);
    }, 'saved');
  }
}

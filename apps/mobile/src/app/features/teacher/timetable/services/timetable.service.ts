import { inject, Injectable, signal, DestroyRef } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom, timeout } from 'rxjs';
import { TeacherStore } from '../../teacher-store.service';
import { Day, Week, Slot, shift } from '../models/timetable';
@Injectable()
export class TimetableService {
  readonly store = inject(TeacherStore);
  readonly locale = this.store.locale;
  private http = inject(HttpClient);
  day = signal<Day | null>(null);
  week = signal<Week | null>(null);
  error = signal(false);
  loading = signal(false);
  selected = signal('');
  mode = signal('today');
  private generation = 0;
  constructor() {
    const refresh = () => {
      if (!document.hidden && !this.loading()) void this.load(this.mode(), this.selected(), true);
    };
    const timer = setInterval(refresh, 60000);
    document.addEventListener('visibilitychange', refresh);
    inject(DestroyRef).onDestroy(() => document.removeEventListener('visibilitychange', refresh));
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }
  async load(mode = 'today', date = '', background = false) {
    const rev = ++this.generation;
    this.error.set(false);
    this.loading.set(!background);
    this.mode.set(mode);
    const weekly = mode === 'weekly';
    const url = '/api/v1/school/teacher/timetable' + (weekly ? '/weekly' : mode === 'today' ? '/today' : '');
    try {
      const result = await firstValueFrom(
        this.http
          .get<Day | Week>(url, { params: date && mode !== 'today' ? { date } : {} })
          .pipe(timeout(15000)),
      );
      if (rev !== this.generation) return;
      if ('days' in result) {
        this.week.set(result);
        this.day.set(result.days.find((x) => x.date === date) ?? result.days[0]);
      } else {
        this.day.set(result);
        this.week.set(null);
      }
      this.selected.set(this.day()!.date);
    } catch {
      if (rev === this.generation) this.error.set(true);
    } finally {
      if (rev === this.generation) this.loading.set(false);
    }
  }
  move(n: number) {
    void this.load(this.mode(), shift(this.selected(), n));
  }
  time(t: string) {
    return new Intl.DateTimeFormat(this.locale.language() + '-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'UTC',
    }).format(new Date('2000-01-01T' + t + 'Z'));
  }
  title(x: Slot) {
    return x.subject || this.locale.translate.instant('tt.' + x.type);
  }
  assignment(x: Slot) {
    return this.store
      .assignments()
      .find(
        (a) =>
          a.academicYearId === x.academicYearId && a.sectionId === x.sectionId && a.subjectId === x.subjectId,
      );
  }
}

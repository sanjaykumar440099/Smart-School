import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { TimetableService } from '../timetable/services/timetable.service';
import { TeacherStore } from '../teacher-store.service';
import { Subject, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
@Component({
  selector: 'teacher-classes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink],
  providers: [TimetableService],
  templateUrl: './classes.page.html',
  styleUrl: './classes.page.scss',
})
export class ClassesPage {
  readonly store = inject(TeacherStore);
  readonly tt = inject(TimetableService);
  readonly schedule = computed(() => {
    const result = new Map<
      string,
      { minutes: number; periods: { day: string; time: string; minutes: number }[] }
    >();
    const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
    for (const [index, day] of (this.tt.week()?.days ?? []).entries()) {
      if (day.holiday) continue;
      for (const slot of day.periods) {
        if (!slot.entryId || slot.status === 'CANCELLED') continue;
        const assignment = this.tt.assignment(slot);
        if (!assignment) continue;
        const item = result.get(assignment.id) ?? { minutes: 0, periods: [] };
        const duration = minutes(slot.endTime) - minutes(slot.startTime);
        item.minutes += duration;
        item.periods.push({
          day: 'tt.short' + (index + 1),
          time: this.tt.time(slot.startTime) + ' – ' + this.tt.time(slot.endTime),
          minutes: duration,
        });
        result.set(assignment.id, item);
      }
    }
    return result;
  });
  readonly locale = this.store.locale;
  private readonly cleanup = inject(DestroyRef).onDestroy(() => this.store.cancel());
  readonly query = signal('');
  readonly limit = signal(12);
  readonly matches = computed(() =>
    this.store
      .assignments()
      .filter((a) => this.store.label(a).toLowerCase().includes(this.query().trim().toLowerCase())),
  );
  private search = new Subject<string>();
  constructor() {
    this.search.pipe(debounceTime(180), takeUntilDestroyed()).subscribe((value) => {
      this.limit.set(12);
      this.query.set(value);
    });
  }
  ngOnInit() {
    this.store.refreshPage = () => this.tt.load('weekly');
    void this.store.refreshPage();
  }
  filter(value: string) {
    this.search.next(value);
  }
}

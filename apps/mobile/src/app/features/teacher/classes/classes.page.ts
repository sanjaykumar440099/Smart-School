import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';
import { Subject, debounceTime } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
@Component({
  selector: 'teacher-classes',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, RouterLink],
  templateUrl: './classes.page.html',
  styleUrl: './classes.page.scss',
})
export class ClassesPage {
  readonly store = inject(TeacherStore);
  readonly api = this.store.api;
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
  filter(value: string) {
    this.search.next(value);
  }
}

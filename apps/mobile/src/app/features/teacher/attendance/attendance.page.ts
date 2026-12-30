import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';

import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { localDay, RegisterRow, Attendance } from '../teacher.models';
@Component({
  selector: 'teacher-attendance',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FormsModule],
  templateUrl: './attendance.page.html',
  styleUrl: './attendance.page.scss',
})
export class AttendancePage {
  readonly store = inject(TeacherStore);
  readonly api = this.store.api;
  readonly locale = this.store.locale;
  private readonly cleanup = inject(DestroyRef).onDestroy(() => this.store.cancel());
  readonly students = inject(ActivatedRoute).snapshot.data['students'] === true;
  readonly date = signal(inject(ActivatedRoute).snapshot.queryParamMap.get('date') || localDay());
  readonly canMark = signal(false);
  readonly correcting = signal(false);
  reason = '';
  private original = new Map<string, Attendance | null>();
  readonly rows = signal<RegisterRow[]>([]);
  readonly query = signal('');
  readonly limit = signal(25);
  readonly options: Attendance[] = ['PRESENT', 'ABSENT', 'LATE', 'EXCUSED'];
  readonly visible = computed(() =>
    this.rows().filter((r) =>
      [r.firstName, r.lastName, r.admissionNumber]
        .join(' ')
        .toLowerCase()
        .includes(this.query().trim().toLowerCase()),
    ),
  );
  readonly complete = computed(() => this.rows().length > 0 && this.rows().every((r) => !!r.status));
  ngOnInit() {
    this.store.refreshPage = () => this.load();
    void this.load();
  }
  async load() {
    const a = this.store.active();
    this.rows.set([]);
    this.limit.set(25);
    if (!a || !this.date()) return;
    await this.store.run(async () => {
      const result = await this.api.register(a, this.date());
      this.canMark.set(result.canMark);
      this.correcting.set(false);
      this.reason = '';
      this.original = new Map(result.students.map((r) => [r.id, r.status]));
      this.rows.set(result.students);
    });
  }
  mark(id: string, status: Attendance) {
    this.rows.update((rows) => rows.map((r) => (r.id === id ? { ...r, status } : r)));
    this.correcting.set(this.rows().some((r) => r.markedAt && this.original.get(r.id) !== r.status));
  }
  all() {
    this.rows.update((rows) => rows.map((r) => ({ ...r, status: r.status ?? 'PRESENT' })));
  }
  async save() {
    const a = this.store.active();
    if (
      !a ||
      !this.canMark() ||
      (this.correcting() && !this.reason.trim()) ||
      !this.complete() ||
      this.store.busy() ||
      !(await this.store.confirm('saveQ'))
    )
      return;
    await this.store.run(async () => {
      await this.api.attend(a, this.date(), this.rows(), this.reason);
    }, true);
    if (!this.store.error()) await this.load();
  }
}

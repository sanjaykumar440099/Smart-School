import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';

import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';
import { FormsModule } from '@angular/forms';
import { Exam, Mark, Result } from '../teacher.models';
@Component({
  selector: 'teacher-examinations',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FormsModule],
  templateUrl: './examinations.page.html',
  styleUrl: './examinations.page.scss',
})
export class ExaminationsPage {
  readonly store = inject(TeacherStore);
  readonly api = this.store.api;
  readonly locale = this.store.locale;
  private readonly cleanup = inject(DestroyRef).onDestroy(() => this.store.cancel());
  readonly exams = signal<Exam[]>([]);
  readonly current = signal<Exam | null>(null);
  readonly rows = signal<Mark[]>([]);
  readonly states: Result[] = ['SCORED', 'EXCUSED', 'ABSENT'];
  readonly visible = computed(() =>
    this.exams().filter((e) => {
      const a = this.store.active();
      return (
        a &&
        a.subjectId === e.subjectId &&
        a.sectionId === e.sectionId &&
        e.examination.academicYearId === a.academicYearId
      );
    }),
  );
  ngOnInit() {
    this.store.refreshPage = () => this.load();
    void this.load();
  }
  async load() {
    this.reset();
    await this.store.run(async () => this.exams.set((await this.api.exams()).schedules));
  }
  reset() {
    this.rows.set([]);
    this.current.set(null);
  }
  async open(exam: Exam) {
    this.reset();
    await this.store.run(async () => {
      const r = await this.api.marks(exam.id);
      this.current.set(exam);
      this.rows.set(r.students.map((s) => ({ ...s, status: s.status ?? 'SCORED' })));
    });
  }
  async save() {
    const exam = this.current();
    if (!exam || !this.rows().length || !(await this.store.confirm('saveQ'))) return;
    await this.store.run(async () => {
      await this.api.grade(exam.id, this.rows());
    }, true);
  }
}

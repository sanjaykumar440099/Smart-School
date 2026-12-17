import {ActivatedRoute} from '@angular/router';
import { ChangeDetectionStrategy, Component, inject, signal, computed, DestroyRef } from '@angular/core';

import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormControl, Validators } from '@angular/forms';
import { Task, Submission, Review, localDay } from '../teacher.models';
@Component({
  selector: 'teacher-homework',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslatePipe, FormsModule, ReactiveFormsModule],
  templateUrl: './homework.page.html',
  styleUrl: './homework.page.scss',
})
export class HomeworkPage {
  readonly store = inject(TeacherStore);
  readonly api = this.store.api;
  readonly locale = this.store.locale;
  private readonly cleanup = inject(DestroyRef).onDestroy(() => this.store.cancel());
  readonly tasks = signal<Task[]>([]);
  readonly editing = signal<Task | null>(null);
  readonly writing = signal(false);
  readonly opened = signal<Task | null>(null);
  readonly rows = signal<Submission[]>([]);
  readonly filter = signal('');
  readonly types = ['HOMEWORK', 'ASSIGNMENT', 'PROJECT', 'READING'];
  readonly states: Review[] = ['PENDING', 'SUBMITTED', 'MISSING', 'LATE', 'EXCUSED'];
  readonly visible = computed(() =>
    this.tasks().filter((t) => {
      const a = this.store.active();
      return (
        a &&
        a.subjectId === t.subjectId &&
        a.sectionId === t.sectionId &&
        t.academicYearId === a.academicYearId &&
        (!this.filter() || t.type === this.filter())
      );
    }),
  );
  private fb = inject(FormBuilder).nonNullable;
  readonly form = this.fb.group({
    title: [
      '',
      [Validators.required, Validators.minLength(2), Validators.maxLength(160), Validators.pattern(/\S.*\S/)],
    ],
    instructions: [
      '',
      [Validators.required, Validators.pattern(/^[\s\S]*\S[\s\S]*$/), Validators.maxLength(10000)],
    ],
    titleHi: '',
    instructionsHi: '',
    type: 'HOMEWORK',
    dueDate: [localDay(), Validators.required],
    maximumScore: new FormControl<number | null>(null, [Validators.min(0.01), Validators.max(10000)]),
  });
  private route=inject(ActivatedRoute);
 ngOnInit() { if(this.route.snapshot.queryParamMap.has('period'))this.edit();
    this.store.refreshPage = () => this.load();
    void this.load();
  }
  async load() {
    await this.store.run(async () => {
      this.tasks.set((await this.api.tasks()).tasks);
    });
  }
  reset() {
    this.writing.set(false);
    this.editing.set(null);
    this.opened.set(null);
    this.rows.set([]);
  }
  edit(t?: Task) {
    this.reset();
    this.form.reset();
    this.writing.set(true);
    if (t) {
      this.editing.set(t);
      this.form.patchValue({
        title: t.title,
        instructions: t.instructions,
        titleHi: t.translations?.[0]?.title ?? '',
        instructionsHi: t.translations?.[0]?.instructions ?? '',
        dueDate: t.dueDate.slice(0, 10),
        type: t.type,
        maximumScore: t.maximumScore === null ? null : Number(t.maximumScore),
      });
    }
  }
  async save() {
    const a = this.store.active();
    if (this.form.invalid || !a) return;
    const { sectionId, subjectId, academicYearId } = a;
    await this.store.run(async () => {
      await this.api.saveTask(
        { ...this.form.getRawValue(), sectionId, academicYearId, subjectId },
        this.editing()?.id,
      );
      this.reset();
    }, true);
    if (!this.store.error()) await this.load();
  }
  async action(t: Task, remove: boolean) {
    if (!(await this.store.confirm(remove ? 'deleteQ' : 'publishQ'))) return;
    await this.store.run(async () => {
      if (remove) await this.api.remove(t.id);
      else await this.api.publish(t.id);
      this.reset();
    }, true);
    if (!this.store.error()) await this.load();
  }
  async open(t: Task) {
    this.reset();
    await this.store.run(async () => {
      this.rows.set((await this.api.submissions(t.id)).students);
      this.opened.set(t);
    });
  }
  async saveReview() {
    const task = this.opened();
    if (!task || !this.rows().length) return;
    await this.store.run(async () => {
      await this.api.review(task.id, this.rows());
      this.reset();
    }, true);
  }
}

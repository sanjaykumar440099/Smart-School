import { FormBuilder, Validators, ReactiveFormsModule } from '@angular/forms';
import { ChangeDetectionStrategy, Component, inject, DestroyRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { TeacherStore } from '../teacher-store.service';

@Component({
  selector: 'teacher-settings',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, TranslatePipe, RouterLink],
  templateUrl: './settings.page.html',
  styleUrl: './settings.page.scss',
})
export class SettingsPage {
  readonly store = inject(TeacherStore);
  readonly api = this.store.api;
  readonly locale = this.store.locale;
  private readonly cleanup = inject(DestroyRef).onDestroy(() => this.store.cancel());
  private fb = inject(FormBuilder).nonNullable;
  readonly name = this.fb.control(this.store.overview()?.teacher.displayName ?? '', [
    Validators.required,
    Validators.pattern(/.*\S.*/),
    Validators.maxLength(160),
  ]);
  readonly password = this.fb.group({
    current: ['', Validators.required],
    next: [
      '',
      [Validators.required, Validators.minLength(8), Validators.maxLength(128), Validators.pattern(/.*\S.*/)],
    ],
    confirm: ['', Validators.required],
  });
  async update() {
    if (this.name.invalid) return;
    await this.store.run(async () => {
      const result = await this.api.profile(this.name.value);
      this.store.overview.update((v) => (v ? { ...v, teacher: { ...v.teacher, ...result } } : v));
    }, true);
  }
  get valid() {
    const { current, next, confirm } = this.password.getRawValue();
    return this.password.valid && current !== next && next === confirm;
  }
  async change() {
    if (!this.valid || !(await this.store.confirm('changeQ'))) return;
    const { current, next } = this.password.getRawValue();
    await this.store.run(async () => {
      await this.api.changePassword(current, next);
      this.password.reset();
      await this.store.logout(false);
    }, true);
  }
  readonly links = ['classes', 'students', 'attendance', 'homework', 'examinations', 'notifications'];
}

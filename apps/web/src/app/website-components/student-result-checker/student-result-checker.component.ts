import {
  Component,
  computed,
  effect,
  inject,
  input,
  signal,
  OnDestroy,
  HostListener,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import type { WebsiteView } from '../../features/public-website/shared/site';
import type { Block } from '../../features/public-website/models/site';
import type { Parts } from '../../features/public-website/shared/layout-tree';
import type {
  Child,
  Lookup,
  Marksheet,
} from '../../features/public-website/results/models/results';
import { ResultsService } from '../../features/public-website/results/services/results.service';
import { ReportCard } from '../../features/public-website/results/report-card/report-card';
import { uniqueById, CheckerStyle } from './student-result-checker.schema';
import { demoOptions } from './student-result-checker.config';
@Component({
  selector: 'student-result-checker',
  imports: [ReactiveFormsModule, ReportCard],
  templateUrl: './student-result-checker.component.html',
  styleUrl: './student-result-checker.component.scss',
})
export class StudentResultChecker implements OnDestroy {
  view = input.required<WebsiteView>();
  block = input<Block>();
  parts = input<Parts>();
  style = computed<CheckerStyle>(() => this.block()?.style || {});
  service = inject(ResultsService);
  fb = inject(FormBuilder).nonNullable;
  form = this.fb.group({
    yearId: ['', Validators.required],
    examId: ['', Validators.required],
    classId: ['', Validators.required],
    sectionId: ['', Validators.required],
    identifier: ['', [Validators.required, Validators.pattern(/\S/)]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    studentId: [''],
  });
  c = this.form.controls;
  data = computed(() => (this.view().preview() ? demoOptions : this.view().resultOptions()));
  hi = computed(() => this.view().hi());
  tr(en: string, hi: string) {
    return this.hi() ? hi : en;
  }
  years = computed(() => uniqueById((this.data()?.exams || []).map((x) => x.year)));
  get exams() {
    return this.data()?.exams.filter((x) => x.year.id === this.c.yearId.value) || [];
  }
  get classes() {
    return uniqueById(
      this.exams.find((x) => x.id === this.c.examId.value)?.sections.map((x) => x.schoolClass) ||
        [],
    );
  }
  get sections() {
    return (
      this.exams
        .find((x) => x.id === this.c.examId.value)
        ?.sections.filter((x) => x.schoolClass.id === this.c.classId.value) || []
    );
  }
  changed(level: number) {
    for (const control of [this.c.examId, this.c.classId, this.c.sectionId].slice(level))
      control.reset();
    this.error.set('');
  }
  children = signal<Child[]>([]);
  report = signal<Marksheet | null>(null);
  busy = signal(false);
  error = signal('');
  token = '';
  private timeout?: ReturnType<typeof setTimeout>;
  private generation = 0;
  private lookup?: Lookup;
  constructor() {
    effect(() => {
      const lang = this.hi() ? 'hi' : 'en';
      if (this.lookup && this.lookup.language !== lang && this.report())
        void this.load({ ...this.lookup, language: lang });
    });
  }
  @HostListener('window:pagehide') reset() {
    this.generation++;
    clearTimeout(this.timeout);
    this.form.reset();
    this.form.enable();
    this.report.set(null);
    this.children.set([]);
    this.error.set('');
    this.lookup = undefined;
    this.token = '';
    this.busy.set(false);
  }
  ngOnDestroy() {
    this.reset();
  }
  private expired() {
    this.reset();
    this.error.set(
      this.tr('Verification expired. Please sign in again.', 'सत्यापन समाप्त हुआ। दोबारा लॉगिन करें।'),
    );
  }
  async submit() {
    if (this.view().preview() || this.busy()) return;
    this.error.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set(
        this.tr(
          'Complete all fields and enter a valid parent email.',
          'सभी विवरण और सही अभिभावक ईमेल दर्ज करें।',
        ),
      );
      return;
    }
    const generation = this.generation;
    if (!this.token) {
      this.busy.set(true);
      try {
        const session = await this.service.login(this.c.email.value.trim(), this.c.password.value);
        if (generation !== this.generation) return;
        if (!session.children.length) throw new Error();
        this.token = session.token;
        this.children.set(session.children);
        this.c.password.reset();
        this.c.password.disable();
        this.c.email.disable();
        this.timeout = setTimeout(() => this.expired(), 290000);
        if (session.children.length > 1) return;
        this.c.studentId.setValue(session.children[0].id);
      } catch {
        if (generation === this.generation)
          this.error.set(
            this.tr(
              'Parent verification failed. Check your school and account or try again later.',
              'सत्यापन विफल। विद्यालय और खाता जाँचें या बाद में प्रयास करें।',
            ),
          );
        return;
      } finally {
        this.busy.set(false);
      }
    }
    if (!this.c.studentId.value) {
      this.error.set(this.tr('Select a child.', 'विद्यार्थी चुनें।'));
      return;
    }
    const { yearId, examId, classId, sectionId, identifier, studentId } = this.form.getRawValue();
    await this.load({
      yearId,
      examId,
      classId,
      sectionId,
      identifier,
      studentId,
      language: this.hi() ? 'hi' : 'en',
    });
  }
  private async load(query: Lookup) {
    this.lookup = query;
    this.busy.set(true);
    const generation = this.generation;
    try {
      const data = await this.service.view(query, this.token);
      if (generation === this.generation && this.lookup === query) this.report.set(data);
    } catch (e) {
      if (generation === this.generation) {
        if (e instanceof HttpErrorResponse && e.status === 401) this.expired();
        else {
          this.report.set(null);
          this.error.set(
            this.tr(
              'Result unavailable. Check the selection or contact the school.',
              'परिणाम उपलब्ध नहीं है। विवरण जाँचें या विद्यालय से संपर्क करें।',
            ),
          );
        }
      }
    } finally {
      this.busy.set(false);
    }
  }
  another() {
    this.reset();
    this.form.enable();
  }
  async download() {
    if (!this.lookup || this.busy()) return;
    const response = this.report();
    if (!response || response.withheld || !response.download) return;
    const generation = this.generation;
    this.busy.set(true);
    try {
      const blob = await this.service.pdf(this.lookup, this.token);
      if (generation !== this.generation) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = response.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 2000);
    } catch (e) {
      if (e instanceof HttpErrorResponse && e.status === 401) this.expired();
      else
        this.error.set(
          this.tr('Download unavailable. Try again later.', 'डाउनलोड उपलब्ध नहीं है। बाद में प्रयास करें।'),
        );
    } finally {
      this.busy.set(false);
    }
  }
}

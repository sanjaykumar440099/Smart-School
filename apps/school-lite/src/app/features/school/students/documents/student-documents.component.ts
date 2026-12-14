import { Component, inject, input, OnChanges, signal } from '@angular/core';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { StudentsService } from '../../services/students.service';

interface StudentDocument { id: string; filename: string; size: number }

@Component({
  selector: 'app-student-documents',
  imports: [TranslatePipe],
  templateUrl: './student-documents.component.html',
  styleUrl: './student-documents.component.scss',
})
export class StudentDocumentsComponent implements OnChanges {
  readonly studentId = input.required<string>();
  readonly items = signal<StudentDocument[]>([]);
  readonly busy = signal(false);
  readonly loading = signal(false);
  readonly message = signal('');
  private readonly api = inject(StudentsService);

  private path(id: string) { return '/students/' + id + '/documents'; }

  ngOnChanges(): void {
    this.items.set([]);
    this.busy.set(false);
    void this.load();
  }

  async load(): Promise<void> {
    const id = this.studentId();
    this.loading.set(true);
    this.message.set('');
    try {
      const items = await firstValueFrom(this.api.get<StudentDocument[]>(this.path(id)));
      if (id === this.studentId()) this.items.set(items);
    } catch {
      if (id === this.studentId()) this.message.set('docs_load_error');
    } finally {
      if (id === this.studentId()) this.loading.set(false);
    }
  }

  async upload(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    if (!file || this.busy()) return;
    input.value = '';
    if (!file.size || file.size > 3 * 1024 * 1024) { this.message.set('docs_size_error'); return; }
    const id = this.studentId();
    const data = new FormData();
    data.append('file', file);
    data.append('filename', file.name);
    this.busy.set(true);
    this.message.set('');
    try {
      const item = await firstValueFrom(this.api.post<StudentDocument>(this.path(id), data));
      if (id !== this.studentId()) return;
      this.items.update(items => [item, ...items.filter(existing => existing.id !== item.id)]);
      this.message.set('docs_saved');
    } catch (error) {
      if (id === this.studentId()) this.message.set((error as {status?: number}).status === 400 ? 'docs_format_error' : 'docs_upload_error');
    } finally { if (id === this.studentId()) this.busy.set(false); }
  }

  async download(item: StudentDocument): Promise<void> {
    const id = this.studentId();
    this.message.set('');
    try {
      const blob = await firstValueFrom(this.api.getBlob(this.path(id) + '/' + item.id));
      if (id !== this.studentId()) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = item.filename;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } catch { if (id === this.studentId()) this.message.set('docs_download_error'); }
  }
}

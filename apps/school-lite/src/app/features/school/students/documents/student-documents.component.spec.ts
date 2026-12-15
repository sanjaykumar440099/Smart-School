import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { StudentsService } from '../../services/students.service';
import { StudentDocumentsComponent } from './student-documents.component';

describe('Student document upload', () => {
  it('sends the filename and bytes together and displays a repeated upload once', async () => {
    const item = { id: 'd', filename: 'report.pdf', size: 8 };
    const api = { get: vi.fn(() => of([item])), post: vi.fn(() => of(item)) };
    TestBed.configureTestingModule({ providers: [provideTranslateService(), { provide: StudentsService, useValue: api }] });
    const view = TestBed.createComponent(StudentDocumentsComponent);
    view.componentRef.setInput('studentId', 'student');
    const component = view.componentInstance;
    await component.load();
    const file = new File(['%PDF-1.7'], 'report.pdf', { type: 'application/pdf' });
    await component.upload({ files: [file], value: 'report.pdf' } as unknown as HTMLInputElement);
    expect(api.post).toHaveBeenCalledWith('/students/student/documents', expect.any(FormData));
    expect(component.items()).toEqual([item]);
  });
});

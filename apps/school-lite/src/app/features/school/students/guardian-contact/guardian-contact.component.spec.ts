import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { StudentsService } from '../../services/students.service';
import { GuardianContactComponent } from './guardian-contact.component';

describe('Guardian contact editor', () => {
  function setup() {
    const put = vi.fn().mockReturnValue(of({ id: 'g' }));
    TestBed.configureTestingModule({ providers: [provideTranslateService(), { provide: StudentsService, useValue: { put } }] });
    const fixture = TestBed.createComponent(GuardianContactComponent);
    fixture.componentRef.setInput('studentId', 's');
    fixture.componentRef.setInput('contact', {
      id: 'g', updatedAt: '2026-12-01T00:00:00.000Z', firstName: 'Mira', lastName: 'Singh', phone: '9876543210', email: null,
    });
    const editor = fixture.componentInstance;
    editor.edit();
    return { editor, put };
  }

  it('saves through the selected student and includes the version originally opened', async () => {
    const { editor, put } = setup();
    editor.draft()!.phone = '9876543211';
    await editor.save();
    expect(put).toHaveBeenCalledWith('/students/s/guardians/g/contact', expect.objectContaining({
      guardianPhone: '9876543211', expectedUpdatedAt: '2026-12-01T00:00:00.000Z',
    }));
    expect(editor.draft()).toBeNull();
  });

  it('keeps a stale draft and prevents duplicate attempts until reloaded', async () => {
    const { editor, put } = setup();
    put.mockReturnValue(throwError(() => ({ status: 409, error: { code: 'GUARDIAN_CHANGED' } })));
    await editor.save();
    await editor.save();
    expect(editor.message()).toBe('guardian_stale');
    expect(editor.draft()).toBeTruthy();
    expect(put).toHaveBeenCalledTimes(1);
  });
});

import { TestBed } from '@angular/core/testing';
import { provideRouter, ActivatedRoute, convertToParamMap } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { StudentsService } from '../../services/students.service';
import { StudentIdCardPage } from './student-id-card.page';

describe('Student ID card', () => {
  it('loads the requested student and shows the active placement in the current year', () => {
    const get = vi.fn().mockReturnValue(of({
      firstName: 'Mira', lastName: 'Singh', admissionNumber: 'A-101',
      enrollments: [false, true].map(isCurrent => ({
        status: 'ACTIVE', academicYear: { name: isCurrent ? 'Current year' : 'Past year', isCurrent },
        section: { name: 'A', schoolClass: { name: 'Grade 5' } },
      })),
    }));
    TestBed.configureTestingModule({ providers: [
      provideRouter([]), provideTranslateService(), { provide: StudentsService, useValue: { get } },
      { provide: ActivatedRoute, useValue: { paramMap: of(convertToParamMap({ studentId: 'test-id' })), snapshot: {} } },
    ] });
    const view = TestBed.createComponent(StudentIdCardPage);
    view.detectChanges();
    const card = view.nativeElement.querySelector('article').textContent;
    expect(get).toHaveBeenCalledWith('/students/test-id');
    expect(card).toContain('A-101');
    expect(card).toContain('Current year');
    expect(card).not.toContain('Past year');
  });
});

import { beforeEach, describe, expect, it } from 'vitest';
import { ClassesPage } from './classes.page';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { provideIonicAngular } from '@ionic/angular';
import { TeacherStore } from '../teacher-store.service';
import { TeacherApi } from '../teacher-api.service';
describe('ClassesPage', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideTranslateService(),
        provideIonicAngular(),
        TeacherApi,
        TeacherStore,
      ],
    });
  });

  it('shows only matching scheduled periods and excludes cancellations from the total', async () => {
    const fixture = TestBed.createComponent(ClassesPage);
    const page = fixture.componentInstance;
    const scope = { academicYearId: 'year', sectionId: '6a', subjectId: 'math' };
    page.store.overview.set({
      teacher: { firstName: 'Test', lastName: 'Teacher', email: 'teacher@example.com' },
      academicYear: null,
      assignments: [
        {
          ...scope,
          id: 'a',
          academicYear: { name: '2026', isCurrent: true },
          section: { name: 'A', schoolClass: { name: '6' } },
          subject: { name: 'Math', code: 'M' },
        },
      ],
    });
    fixture.detectChanges();
    const slot = { ...scope, entryId: '1', startTime: '08:15', endTime: '09:00', status: 'COMPLETED' };
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/school/teacher/timetable/weekly')
      .flush({
        days: [
          {
            date: '2026-12-14',
            periods: [
              slot,
              { ...slot, entryId: '2', status: 'CANCELLED' },
              { ...slot, entryId: '3', sectionId: '6b' },
              { ...slot, entryId: '4', subjectId: 'science' },
              { ...slot, entryId: '5', startTime: '09:05', endTime: '09:45', status: 'UPCOMING' },
            ],
          },
        ],
      });
    await fixture.whenStable();
    expect(page.schedule().get('a')?.minutes).toBe(85);
    expect(page.schedule().get('a')?.periods).toHaveLength(2);
    fixture.destroy();
  });

  it('initializes the view with no records', () => {
    const fixture = TestBed.createComponent(ClassesPage);
    fixture.detectChanges();
    expect(fixture.componentInstance.store.assignments()).toEqual([]);
    fixture.destroy();
  });
});

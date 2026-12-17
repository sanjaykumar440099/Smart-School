import { it, expect } from 'vitest';
import { TeacherTimetablePage } from './teacher-timetable.page';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { TimetableService } from '../../services/timetable.service';
it('clears stale choices on a section change', () => {
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideRouter([]), provideTranslateService(), TimetableService],
  });
  const f = TestBed.createComponent(TeacherTimetablePage);
  const c = f.componentInstance;
  c.cover = 'previous';
  c.available.set([]);
  c.reset();
  expect(c.cover).toBe('');
  expect(c.available()).toBeNull();
  f.destroy();
});

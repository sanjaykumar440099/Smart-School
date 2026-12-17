import { it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideIonicAngular } from '@ionic/angular';
import { TeacherStore } from '../../../teacher-store.service';
import { TeacherApi } from '../../../teacher-api.service';
import { TimetableService } from '../../services/timetable.service';
import { PeriodCardComponent } from './period-card.component';
it('keeps cancelled periods read only', () => {
  TestBed.configureTestingModule({
    providers: [
      provideTranslateService(),
      provideHttpClient(),
      provideRouter([]),
      provideIonicAngular(),
      TeacherStore,
      TeacherApi,
      TimetableService,
    ],
  });
  const f = TestBed.createComponent(PeriodCardComponent);
  f.componentRef.setInput('slot', {
    status: 'CANCELLED',
    subject: 'Science',
    startTime: '09:00',
    endTime: '09:45',
  });
  f.componentRef.setInput('date', '2026-12-17');
  f.componentInstance.open.set(true);
  f.detectChanges();
  expect(f.nativeElement.textContent).toContain('Science');
  expect(f.nativeElement.querySelector('a')).toBeNull();
  f.destroy();
});

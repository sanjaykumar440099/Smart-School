import { it, expect } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { provideTranslateService } from '@ngx-translate/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideIonicAngular } from '@ionic/angular';
import { TeacherStore } from '../../../teacher-store.service';
import { TeacherApi } from '../../../teacher-api.service';
import { TimetableService } from '../../services/timetable.service';
import { ScheduleSummaryComponent } from './schedule-summary.component';
it('shows loading until the timetable arrives', () => {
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
  const f = TestBed.createComponent(ScheduleSummaryComponent);
  f.detectChanges();
  expect(f.nativeElement.textContent).toContain('tt.loading');
  expect(f.nativeElement.querySelector('.counts')).toBeNull();
  f.destroy();
});

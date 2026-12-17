import { describe, expect, it } from 'vitest';
import { NotificationsPage } from './notifications.page';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { provideIonicAngular } from '@ionic/angular';
import { TeacherStore } from '../teacher-store.service';
import { TeacherApi } from '../teacher-api.service';
describe('NotificationsPage', () => {
  it('initializes the view with no records', () => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideTranslateService(),
        provideIonicAngular(),
        TeacherApi,
        TeacherStore,
      ],
    });
    const fixture = TestBed.createComponent(NotificationsPage);
    fixture.detectChanges();
    expect(fixture.componentInstance.store.assignments()).toEqual([]);
    fixture.destroy();
  });
});

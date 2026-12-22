import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { SessionService } from '../../../core/auth/session.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { reflectComponentType } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { SchoolTransportPage } from './transport.page';

describe('SchoolTransportPage', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(SchoolTransportPage)?.isStandalone).toBe(true);
  });
});

describe('Transport workspace rendering', () => {
  for (const success of [true, false]) {
    it('clears the spinner without a click after HTTP ' + (success ? 'success' : 'failure'), async () => {
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]), provideHttpClient(), provideHttpClientTesting(), provideTranslateService(),
          { provide: SessionService, useValue: {} },
          { provide: LanguageService, useValue: { locale: () => 'en-IN' } },
        ],
      });
      const fixture = TestBed.createComponent(SchoolTransportPage);
      const root: HTMLElement = fixture.nativeElement;
      await fixture.whenStable();
      expect(root.querySelector('.spinner')).toBeTruthy();
      const http = TestBed.inject(HttpTestingController);
      const request = http.expectOne('/api/v1/school/transport/admin');
      if (success) {
        request.flush({ academicYears: [], vehicles: [], drivers: [], routes: [], allocations: [], students: [] });
      } else {
        request.flush({ message: 'Transport unavailable' }, { status: 503, statusText: 'Unavailable' });
      }
      await Promise.resolve();
      await fixture.whenStable();
      expect(root.querySelector('.spinner')).toBeNull();
      expect(root.querySelector(success ? '.stats-row' : '[role="alert"]')).toBeTruthy();
      if (success) {
        http.expectNone('/api/v1/school/transport/operations');
        await fixture.whenStable();
      }
      http.verify();
    });
  }
});

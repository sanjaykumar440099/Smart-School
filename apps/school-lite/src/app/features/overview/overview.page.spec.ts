import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import english from '../../../../public/assets/i18n/en.json';
import hindi from '../../../../public/assets/i18n/hi.json';
import { LanguageService } from '../../core/i18n/language.service';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { OverviewPage } from './overview.page';
import { SchoolOverviewService } from './services/school-overview.service';

describe('OverviewPage', () => {
  it('formats outstanding fees using Indian digit grouping', () => {
    const summary = { students: { active: 2 }, staff: { active: 1 }, attendance: { rate: null }, fees: { outstanding: 215000 } };
    TestBed.configureTestingModule({ providers: [
      provideRouter([]), provideTranslateService(),
      { provide: SchoolOverviewService, useValue: { load: () => of({ summary, trend: [], notices: [] }) } },
    ] });
    const translations = TestBed.inject(TranslateService);
    translations.setTranslation('en', english);
    translations.use('en');
    const view = TestBed.createComponent(OverviewPage);
    view.detectChanges();
    expect(view.nativeElement.textContent).toContain('2,15,000');
  });

  it('shows an unavailable state when analytics cannot be read', () => {
    TestBed.configureTestingModule({providers: [provideRouter([]), provideTranslateService(), {provide: SchoolOverviewService, useValue: {load: () => of({summary: null, trend: [], notices: []})}}]});
    const translations = TestBed.inject(TranslateService);
    translations.setTranslation('en', english);
    translations.use('en');
    const view = TestBed.createComponent(OverviewPage);
    view.detectChanges();
    expect(view.nativeElement.textContent).toContain('School analytics are unavailable');
    translations.setTranslation('hi', hindi);
    translations.use('hi');
    view.detectChanges();
    expect(view.nativeElement.textContent).toContain(hindi.school_analytics_are_unavailable);
    expect(TestBed.inject(LanguageService).locale()).toBe('hi-IN');
  });
});

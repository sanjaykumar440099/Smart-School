import { TestBed } from '@angular/core/testing';
import { provideTranslateService, TranslateService } from '@ngx-translate/core';
import { afterEach, describe, expect, it } from 'vitest';
import { LanguageService } from './language.service';
import { TenantBrandingService } from '../tenant/tenant-branding.service';
import english from '../../../../public/assets/i18n/en.json';
import hindi from '../../../../public/assets/i18n/hi.json';

describe('School language selection', () => {
  afterEach(() => {
    localStorage.removeItem('smart-school.language.admin-one');
    document.documentElement.lang = 'en';
  });

  it('uses the school default and restores each administrator preference', async () => {
    TestBed.configureTestingModule({ providers: [provideTranslateService()] });
    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', english);
    translate.setTranslation('hi', hindi);
    TestBed.inject(TenantBrandingService).apply({ defaultLanguage: 'hi' });
    const service = TestBed.inject(LanguageService);

    await service.initialize('admin-one');
    expect(document.documentElement.lang).toBe('hi');
    await service.setLanguage('en');
    await service.initialize('admin-two');
    expect(service.currentLanguage()).toBe('hi');
    await service.initialize('admin-one');
    expect(service.currentLanguage()).toBe('en');
  });

  it('provides matching English and Hindi keys', () => {
    expect(Object.keys(english).sort()).toEqual(Object.keys(hindi).sort());
  });
});

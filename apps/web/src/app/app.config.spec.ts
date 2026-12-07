import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { initializeSmartSchoolApp } from './app.config';
import { LanguageService } from './core/i18n/language.service';
import { TenantConfigService } from './core/tenant/tenant-config.service';

describe('initializeSmartSchoolApp', () => {
  it('resolves both services inside the injection context before awaiting either initializer', async () => {
    const calls: string[] = [];
    const tenantConfig = {
      initialize: vi.fn(async () => { calls.push('tenant'); }),
    };
    const language = {
      initialize: vi.fn(async () => { calls.push('language'); }),
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: TenantConfigService, useValue: tenantConfig },
        { provide: LanguageService, useValue: language },
      ],
    });

    await expect(TestBed.runInInjectionContext(initializeSmartSchoolApp)).resolves.toBeUndefined();
    expect(calls).toEqual(['tenant', 'language']);
  });
});

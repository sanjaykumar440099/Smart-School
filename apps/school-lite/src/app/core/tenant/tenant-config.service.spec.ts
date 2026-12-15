import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { TenantConfigService } from './tenant-config.service';
import { TenantBrandingService } from './tenant-branding.service';

describe('public school identity', () => {
  it('applies the domain-resolved school name, logo and saved palette before login', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const branding = TestBed.inject(TenantBrandingService);
    const loading = TestBed.inject(TenantConfigService).initialize();
    const request = TestBed.inject(HttpTestingController).expectOne('/api/v1/public/tenant-config');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({ tenant: { name: 'Example Academy' }, branding: {
      browserTitle: 'Academy', primaryColor: '#5544cc', sidebarColor: '#172240',
      logoUrl: '/api/v1/public/assets/test/logo.webp', defaultLanguage: 'HI',
    } });
    await loading;
    expect(branding.schoolName()).toBe('Example Academy');
    expect(branding.branding().logoUrl).toContain('/api/v1/public/assets/test/logo.webp');
    expect(branding.branding().defaultLanguage).toBe('hi');
    expect(document.documentElement.style.getPropertyValue('--ss-primary')).toBe('#5544cc');
    expect(document.documentElement.style.getPropertyValue('--ss-sidebar')).toBe('#172240');
  });
});

import { NotFoundException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicService } from './public.service.js';

describe('PublicService', () => {
  const schoolDomain = { findFirst: vi.fn() };
  const assets = { get: vi.fn() };
  const service = new PublicService({ schoolDomain, platformConfig: {findUnique: vi.fn()} } as never, assets as never);

  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv('PUBLIC_API_ORIGIN', 'https://api.smart-school.test/');
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('uses only the normalized verified hostname and returns public branding', async () => {
    schoolDomain.findFirst.mockResolvedValue({
      school: {
        id: '6f0bbdc6-7738-4e48-aad6-8a89adf8e7ae',
        name: 'Sunrise School',
        slug: 'sunrise',
        branding: {
          browserTitle: 'Sunrise School',
          logoObjectKey: 'schools/6f0bbdc6-7738-4e48-aad6-8a89adf8e7ae/branding/logo-12345678-1234-4321-8765-123456789abc.webp',
          faviconObjectKey: null,
          primaryColor: '#0055aa',
          secondaryColor: '#168b87',
          accentColor: '#e7a34a',
          backgroundColor: '#f5f7fc',
          headerColor: '#ffffff',
          sidebarColor: '#eef1fb',
          themeMode: 'LIGHT',
          approvedFont: 'system',
          loginPageVariant: 'standard',
          defaultLanguage: 'HI',
        },
        modules: [{ moduleCode: 'attendance' }, { moduleCode: 'dashboard' }],
      },
    });

    const result = await service.getTenantConfig('SUNRISE.EXAMPLE.');

    expect(schoolDomain.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          hostname: 'sunrise.example',
          verifiedAt: { not: null },
          school: { status: 'ACTIVE' },
        },
      }),
    );
    expect(result.tenant.name).toBe('Sunrise School');
    expect(result.branding.logoUrl).toBe('https://api.smart-school.test/api/v1/public/assets/6f0bbdc6-7738-4e48-aad6-8a89adf8e7ae/logo-12345678-1234-4321-8765-123456789abc.webp?tenantHost=sunrise.example');
    expect(result.branding.defaultLanguage).toBe('HI');
    expect(result.modules).toEqual(['attendance', 'dashboard']);
  });

  it('does not resolve an unverified, inactive, or unknown school domain', async () => {
    schoolDomain.findFirst.mockResolvedValue(null);

    await expect(service.getTenantConfig('unknown.example')).rejects.toBeInstanceOf(NotFoundException);
    expect(schoolDomain.findFirst).toHaveBeenCalledTimes(1);
  });

  it('rejects host values containing paths before querying the database', async () => {
    await expect(service.getTenantConfig('school.example/path')).rejects.toBeInstanceOf(NotFoundException);
    expect(schoolDomain.findFirst).not.toHaveBeenCalled();
  });

  it('serves an assigned image only on a verified school hostname', async () => {
    const schoolId = '6f0bbdc6-7738-4e48-aad6-8a89adf8e7ae';
    const key = `schools/${schoolId}/branding/logo-9cae0a03-14b7-46c9-8f40-aa55ccf71aba.webp`;
    schoolDomain.findFirst.mockResolvedValue({ school: { id: schoolId, branding: { logoObjectKey: key, faviconObjectKey: null } } });
    assets.get.mockResolvedValue({ body: Buffer.from('webp'), contentType: 'image/webp' });

    await expect(service.getBrandingAsset('school.example', schoolId, 'logo-9cae0a03-14b7-46c9-8f40-aa55ccf71aba.webp'))
      .resolves.toEqual({ body: Buffer.from('webp'), contentType: 'image/webp' });
    await expect(service.getBrandingAsset('other.example', schoolId, 'logo-9cae0-14b7-46c9-8f40-aa55ccf71aba.webp'))
      .rejects.toBeInstanceOf(NotFoundException);
    expect(assets.get).toHaveBeenCalledTimes(1);
  });
});

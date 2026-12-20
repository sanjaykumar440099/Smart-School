
import { Injectable, NotFoundException } from '@nestjs/common';
import { domainToASCII } from 'node:url';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import {
  AssetStorageService,
  type StoredAsset,
} from '../assets/asset-storage.service.js';
import type { TenantConfigDto } from './tenant-config.dto.js';

@Injectable()
export class PublicService {
  constructor(
    private readonly prisma: PlatformPrismaService,
    private readonly assets: AssetStorageService,
  ) {}

  async getTenantConfig(hostname: string): Promise<TenantConfigDto> {
    const host = this.normalizeHostname(hostname);

    const domain = await this.prisma.schoolDomain.findFirst({
      where: {
        hostname: host,
        verifiedAt: { not: null },
        school: { status: 'ACTIVE' },
      },
      select: {
        school: {
          select: {
            id: true,
            name: true,
            slug: true,
            branding: true,
            modules: {
              where: {
                enabled: true,
                module: { isAvailable: true },
              },
              select: { moduleCode: true },
              orderBy: { moduleCode: 'asc' },
            },
          },
        },
      },
    });

    const school = domain?.school;

    if (!school?.branding) {
      throw new NotFoundException({
        code: 'TENANT_DOMAIN_NOT_FOUND',
        message: 'No active school is configured for this verified domain',
      });
    }

    const branding = school.branding;
    const policy = await this.prisma.platformConfig.findUnique({where:{key:'appearance-policy:'+school.id}});

    return {
      tenant: {
        id: school.id,
        name: school.name,
        slug: school.slug,
      },
      branding: {
        browserTitle: branding.browserTitle,
        logoUrl: this.assetUrl(
          host,
          school.id,
          branding.logoObjectKey,
        ),
        faviconUrl: this.assetUrl(
          host,
          school.id,
          branding.faviconObjectKey,
        ),
        primaryColor: branding.primaryColor,
        secondaryColor: branding.secondaryColor,
        accentColor: branding.accentColor,
        backgroundColor: branding.backgroundColor,
        headerColor: branding.headerColor,
        sidebarColor: branding.sidebarColor,
        themeMode: branding.themeMode,
        allowUserThemeOverride: policy?.value !== 'locked' && policy?.value !== 'locked-system',
        systemTheme: policy?.value === 'system' || policy?.value === 'locked-system',
        approvedFont: branding.approvedFont,
        loginPageVariant: branding.loginPageVariant,
        defaultLanguage: branding.defaultLanguage,
      },
      modules: school.modules.map(({ moduleCode }) => moduleCode),
    };
  }

  async getBrandingAsset(
    hostname: string,
    schoolId: string,
    fileName: string,
  ): Promise<StoredAsset> {
    const host = this.normalizeHostname(hostname);

    if (!/^(?:logo|favicon)-[0-9a-f-]{36}\.webp$/.test(fileName)) {
      throw this.assetNotFound();
    }

    const domain = await this.prisma.schoolDomain.findFirst({
      where: {
        hostname: host,
        verifiedAt: { not: null },
        schoolId,
        school: { status: 'ACTIVE' },
      },
      select: {
        school: {
          select: {
            id: true,
            branding: {
              select: {
                logoObjectKey: true,
                faviconObjectKey: true,
              },
            },
          },
        },
      },
    });

    const key = `schools/${schoolId}/branding/${fileName}`;

    if (
      !domain?.school ||
      ![
        domain.school.branding?.logoObjectKey,
        domain.school.branding?.faviconObjectKey,
      ].includes(key)
    ) {
      throw this.assetNotFound();
    }

    try {
      return await this.assets.get(key);
    } catch (error) {
      const cause = error as NodeJS.ErrnoException & {
        name?: string;
      };

      if (
        cause.code === 'ENOENT' ||
        cause.name === 'NoSuchKey' ||
        cause.name === 'NotFound'
      ) {
        throw this.assetNotFound();
      }

      throw error;
    }
  }

  private normalizeHostname(hostname: string): string {
    const candidate = hostname
      .trim()
      .replace(/\.$/, '')
      .toLowerCase();

    const normalized = domainToASCII(candidate);

    const validHostname =
      /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/;

    if (
      !candidate ||
      /[/\\?#@:\s]/.test(candidate) ||
      !normalized ||
      !validHostname.test(normalized)
    ) {
      throw new NotFoundException({
        code: 'TENANT_DOMAIN_NOT_FOUND',
        message: 'No active school is configured for this verified domain',
      });
    }

    return normalized;
  }

  /**
   * Generate a public branding URL dynamically for every tenant.
   *
   * Storage remains private and assets are delivered through
   * the validated public branding API endpoint.
   *
   * PUBLIC_API_ORIGIN is shared by all tenants.
   */
  private assetUrl(
    hostname: string,
    schoolId: string,
    objectKey: string | null,
  ): string | null {
    if (!objectKey) {
      return null;
    }

    const expectedPrefix = `schools/${schoolId}/branding/`;

    if (!objectKey.startsWith(expectedPrefix)) {
      return null;
    }

    const fileName = objectKey.slice(expectedPrefix.length);

    if (!/^(?:logo|favicon)-[0-9a-f-]{36}\.webp$/.test(fileName)) {
      return null;
    }

    const assetPath =
      `/api/v1/public/assets/` +
      `${encodeURIComponent(schoolId)}/` +
      `${encodeURIComponent(fileName)}` +
      `?tenantHost=${encodeURIComponent(hostname)}`;

    const apiOrigin = process.env.PUBLIC_API_ORIGIN
      ?.trim()
      .replace(/\/+$/, '');

    return apiOrigin
      ? `${apiOrigin}${assetPath}`
      : assetPath;
  }

  private assetNotFound(): NotFoundException {
    return new NotFoundException({
      code: 'BRANDING_ASSET_NOT_FOUND',
      message: 'The requested school branding asset was not found.',
    });
  }
}

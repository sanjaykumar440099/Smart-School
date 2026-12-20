import { Injectable, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { AssetStorageService } from '../assets/asset-storage.service.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { normalizeBrandingImage, type UploadedBrandingImage } from './branding-image.js';
import type { UpdateBrandingDto } from './dto/update-branding.dto.js';

@Injectable()
export class SchoolBrandingService {
  constructor(
    private readonly prisma: PlatformPrismaService,
    private readonly assets: AssetStorageService,
  ) {}

  async get(schoolId: string) {
    const branding = await this.prisma.schoolBranding.findUnique({ where: { schoolId } });
    if (!branding) throw new NotFoundException({ code: 'SCHOOL_BRANDING_NOT_FOUND', message: 'School branding was not found.' });
    const policy = await this.prisma.platformConfig.findUnique({where:{key:'appearance-policy:'+schoolId}});
    return {
      ...branding,
      themeMode: policy?.value === 'system' || policy?.value === 'locked-system' ? 'SYSTEM' : branding.themeMode,
      allowUserThemeOverride: policy?.value !== 'locked' && policy?.value !== 'locked-system',
      logoUrl: this.assetUrl(schoolId, branding.logoObjectKey),
      faviconUrl: this.assetUrl(schoolId, branding.faviconObjectKey),
    };
  }

  async update(schoolId: string, actorUserId: string, input: UpdateBrandingDto, platform = false) {
    await this.prisma.$transaction(async (tx) => {
      const { themeMode, allowUserThemeOverride, ...colors } = input;
      const key = 'appearance-policy:' + schoolId;
      const existing = await tx.platformConfig.findUnique({where:{key}});
      const locked = existing?.value === 'locked' || existing?.value === 'locked-system';
      const mode = platform || !locked ? themeMode : undefined;
      if (mode || (platform && typeof allowUserThemeOverride === 'boolean')) {
        const restrict = platform && typeof allowUserThemeOverride === 'boolean' ? !allowUserThemeOverride : locked;
        const system = mode ? mode === 'SYSTEM' : existing?.value === 'system' || existing?.value === 'locked-system';
        const value = restrict ? (system ? 'locked-system' : 'locked') : (system ? 'system' : 'default');
        await tx.platformConfig.upsert({where:{key}, create:{key,value}, update:{value}});
      }
      await tx.schoolBranding.update({ where: { schoolId }, data: {
        ...colors, ...(mode && mode !== 'SYSTEM' ? { themeMode: mode } : {}),
      } });
      await tx.platformAuditLog.create({
        data: {
          actorUserId,
          schoolId,
          action: 'school.branding.update',
          entityType: 'SchoolBranding',
          entityId: schoolId,
          metadata: { fields: Object.keys(input).sort() },
        },
      });
    });
    return this.get(schoolId);
  }

  async uploadAsset(schoolId: string, actorUserId: string, kind: 'logo' | 'favicon', file: UploadedBrandingImage | undefined) {
    const image = await normalizeBrandingImage(file, kind);
    const objectKey = `schools/${schoolId}/branding/${kind}-${randomUUID()}.webp`;
    await this.assets.put(objectKey, image.buffer);

    let previousKey: string | null;
    try {
      previousKey = await this.prisma.$transaction(async (tx) => {
        const previous = await tx.schoolBranding.findUniqueOrThrow({
          where: { schoolId },
          select: { logoObjectKey: true, faviconObjectKey: true },
        });
        const previousAssetKey = kind === 'logo' ? previous.logoObjectKey : previous.faviconObjectKey;
        await tx.schoolBranding.update({
          where: { schoolId },
          data: kind === 'logo' ? { logoObjectKey: objectKey } : { faviconObjectKey: objectKey },
        });
        await tx.platformAuditLog.create({
          data: {
            actorUserId,
            schoolId,
            action: `school.branding.${kind}.upload`,
            entityType: 'SchoolBranding',
            entityId: schoolId,
            metadata: { format: 'webp', width: image.width, height: image.height, sizeBytes: image.buffer.length },
          },
        });
        return previousAssetKey;
      });
    } catch (error) {
      try { await this.assets.delete(objectKey); } catch { this.assets.logCleanupFailure(objectKey); }
      throw error;
    }

    if (previousKey && previousKey !== objectKey && previousKey.startsWith(`schools/${schoolId}/branding/`)) {
      try { await this.assets.delete(previousKey); } catch { this.assets.logCleanupFailure(previousKey); }
    }
    return { objectKey, url: this.assetUrl(schoolId, objectKey) };
  }

  private assetUrl(schoolId: string, objectKey: string | null): string | null {
    if (!objectKey || !objectKey.startsWith(`schools/${schoolId}/branding/`)) return null;
    const key = objectKey.split('/').map(encodeURIComponent).join('/');
    const baseUrl = process.env.PUBLIC_ASSET_BASE_URL?.replace(/\/$/, '');
    if (baseUrl) return `${baseUrl}/${key}`;
    const fileName = encodeURIComponent(objectKey.split('/').at(-1) ?? '');
    return `/api/v1/public/assets/${encodeURIComponent(schoolId)}/${fileName}`;
  }
}

import { Body, Controller, Get, Header, Patch, Req, UseGuards } from '@nestjs/common';
import { IsIn } from 'class-validator';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { PlatformAccessTokenGuard, PlatformRoles, type AuthenticatedPlatformRequest } from './platform-access-token.guard.js';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from './school-access-token.guard.js';

class AppearanceDto {
  @IsIn(['LIGHT','DARK','SYSTEM','DEFAULT'])
  preference!: 'LIGHT' | 'DARK' | 'SYSTEM' | 'DEFAULT';
}

@ApiTags('Appearance')
@ApiBearerAuth()
@Controller('preferences')
export class ThemeController {
  constructor(private readonly db: PlatformPrismaService) {}

  private async appearance(id: string, school?: string, input?: AppearanceDto) {
    const key = 'appearance:' + (school ?? 'platform') + ':' + id;
    const schoolDefault = school ? await this.db.schoolBranding.findUnique({
      where: { schoolId: school }, select: { themeMode: true }
    }) : null;
    const rule = school ? await this.db.platformConfig.findUnique({where: {key:'appearance-policy:'+school}}) : null;
    const locked = rule?.value === 'locked' || rule?.value === 'locked-system';
    const mode = rule?.value === 'system' || rule?.value === 'locked-system' ? 'SYSTEM' : schoolDefault?.themeMode ?? 'SYSTEM';
    const stored = input && !locked
      ? await this.db.platformConfig.upsert({where: {key}, create: {key, value:input.preference}, update:{value:input.preference}})
      : await this.db.platformConfig.findUnique({where:{key}});
    return { preference: stored?.value ?? 'DEFAULT', mode, locked };
  }

  @Get('platform/theme')
  @Header('Cache-Control','private, no-store')
  @UseGuards(PlatformAccessTokenGuard)
  @PlatformRoles('PLATFORM_SUPPORT','PLATFORM_BILLING')
  platform(@Req() req: AuthenticatedPlatformRequest) {
    return this.appearance(req.platformUser.id, undefined);
  }

  @Patch('platform/theme')
  @Header('Cache-Control','private, no-store')
  @UseGuards(PlatformAccessTokenGuard)
  @PlatformRoles('PLATFORM_SUPPORT','PLATFORM_BILLING')
  savePlatform(@Req() req: AuthenticatedPlatformRequest, @Body() body: AppearanceDto) {
    return this.appearance(req.platformUser.id, undefined, body);
  }

  @Get('school/theme')
  @Header('Cache-Control','private, no-store')
  @UseGuards(SchoolAccessTokenGuard)
  school(@Req() req: AuthenticatedSchoolRequest) {
    return this.appearance(req.schoolUser.id, req.schoolUser.schoolId);
  }

  @Patch('school/theme')
  @Header('Cache-Control','private, no-store')
  @UseGuards(SchoolAccessTokenGuard)
  saveSchool(@Req() req: AuthenticatedSchoolRequest, @Body() body: AppearanceDto) {
    return this.appearance(req.schoolUser.id, req.schoolUser.schoolId, body);
  }
}

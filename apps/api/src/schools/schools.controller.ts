import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Patch, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlatformAccessTokenGuard } from '../auth/platform-access-token.guard.js';
import type { AuthenticatedPlatformRequest } from '../auth/platform-access-token.guard.js';
import { RegisterSchoolDto } from './dto/register-school.dto.js';
import { SchoolRegistrationService } from './school-registration.service.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { SchoolBrandingService } from './school-branding.service.js';
import { UpdateBrandingDto } from './dto/update-branding.dto.js';
import { UpdateSchoolModuleDto } from './dto/update-school-module.dto.js';
import type { UploadedBrandingImage } from './branding-image.js';

@ApiTags('Platform schools')
@ApiBearerAuth()
@UseGuards(PlatformAccessTokenGuard)
@Controller('platform/schools')
export class SchoolsController {
  constructor(
    private readonly schools: SchoolRegistrationService,
    private readonly branding: SchoolBrandingService,
    private readonly prisma: PlatformPrismaService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List registered schools for the Super Admin dashboard' })
  async list() {
    const schools = await this.prisma.school.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        createdAt: true,
        domains: { select: { hostname: true, isPrimary: true, verifiedAt: true } },
        subscription: { select: { status: true, nextRenewalAt: true, plan: { select: { name: true } } } },
      },
    });
    return { items: schools };
  }

  @Post()
  @ApiOperation({ summary: 'Register a school and queue its independent database provisioning' })
  register(
    @Body() input: RegisterSchoolDto,
    @Headers('idempotency-key') idempotencyKey: string,
    @Req() request: AuthenticatedPlatformRequest,
  ) {
    return this.schools.register(input, idempotencyKey, request.platformUser.id);
  }

  @Post(':schoolId/domains/:domainId/verify')
  @ApiOperation({ summary: 'Verify a school domain using its DNS TXT challenge' })
  verifyDomain(
    @Param('schoolId', new ParseUUIDPipe()) schoolId: string,
    @Param('domainId', new ParseUUIDPipe()) domainId: string,
    @Req() request: AuthenticatedPlatformRequest,
  ) {
    return this.schools.verifyDomain(schoolId, domainId, request.platformUser.id);
  }

  @Post(':schoolId/domain-challenge')
  @ApiOperation({ summary: 'Issue or rotate a primary-domain DNS TXT verification challenge' })
  challenge(
    @Param('schoolId', new ParseUUIDPipe()) schoolId: string,
    @Req() request: AuthenticatedPlatformRequest,
  ) {
    return this.schools.issueDomainChallenge(schoolId, request.platformUser.id);
  }

  @Patch(':schoolId/modules/:moduleCode')
  @ApiOperation({ summary: 'Enable or disable a school module' })
  setModuleEnabled(
    @Param('schoolId', new ParseUUIDPipe()) schoolId: string,
    @Param('moduleCode') moduleCode: string,
    @Body() input: UpdateSchoolModuleDto,
    @Req() request: AuthenticatedPlatformRequest,
  ) {
    return this.schools.setModuleEnabled(schoolId, moduleCode, input.enabled, request.platformUser.id, input.grantAdminMenus);
  }

  @Get(':schoolId/branding')
  @ApiOperation({ summary: 'Get branding configuration for any school as a Super Admin' })
  getBranding(@Param('schoolId', new ParseUUIDPipe()) schoolId: string) {
    return this.branding.get(schoolId);
  }

  @Patch(':schoolId/branding')
  @ApiOperation({ summary: 'Update branding configuration for any school as a Super Admin' })
  updateBranding(
    @Param('schoolId', new ParseUUIDPipe()) schoolId: string,
    @Body() input: UpdateBrandingDto,
    @Req() request: AuthenticatedPlatformRequest,
  ) {
    return this.branding.update(schoolId, request.platformUser.id, input, true);
  }

  @Post(':schoolId/branding/logo')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 3 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } }, required: ['file'] } })
  @ApiOperation({ summary: 'Upload or replace a school logo' })
  uploadLogo(
    @Param('schoolId', new ParseUUIDPipe()) schoolId: string,
    @UploadedFile() file: UploadedBrandingImage | undefined,
    @Req() request: AuthenticatedPlatformRequest,
  ) {
    return this.branding.uploadAsset(schoolId, request.platformUser.id, 'logo', file);
  }

  @Post(':schoolId/branding/favicon')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 3 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } }, required: ['file'] } })
  @ApiOperation({ summary: 'Upload or replace a school favicon' })
  uploadFavicon(
    @Param('schoolId', new ParseUUIDPipe()) schoolId: string,
    @UploadedFile() file: UploadedBrandingImage | undefined,
    @Req() request: AuthenticatedPlatformRequest,
  ) {
    return this.branding.uploadAsset(schoolId, request.platformUser.id, 'favicon', file);
  }
}

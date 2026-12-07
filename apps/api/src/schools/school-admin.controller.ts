import { Body, Controller, Get, Patch, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { UpdateBrandingDto } from './dto/update-branding.dto.js';
import { SchoolBrandingService } from './school-branding.service.js';
import type { UploadedBrandingImage } from './branding-image.js';

@ApiTags('School administration')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@Controller('school')
export class SchoolAdminController {
  constructor(
    private readonly prisma: PlatformPrismaService,
    private readonly branding: SchoolBrandingService,
    private readonly tenantDatabases: TenantDatabaseClientManager,
  ) {}

  @Get('dashboard')
  @RequirePermissions('school:dashboard:read')
  @ApiOperation({ summary: 'Get the current school foundation dashboard' })
  async dashboard(@Req() request: AuthenticatedSchoolRequest) {
    const school = await this.prisma.school.findUniqueOrThrow({
      where: { id: request.schoolUser.schoolId },
      select: {
        id: true,
        name: true,
        slug: true,
        status: true,
        createdAt: true,
        modules: { where: { enabled: true }, select: { moduleCode: true }, orderBy: { moduleCode: 'asc' } },
      },
    });
    const database = await this.tenantDatabases.withSchoolClient(school.id, (client) =>
      client.schoolDatabaseMetadata.findUnique({ where: { schoolId: school.id } }),
    );
    return {
      school: { id: school.id, name: school.name, slug: school.slug, status: school.status },
      role: request.schoolUser.role,
      enabledModules: school.modules.map(({ moduleCode }) => moduleCode),
      database: database ? { schemaVersion: database.schemaVersion, initializedAt: database.initializedAt } : null,
      foundation: { createdAt: school.createdAt },
    };
  }

  @Get('branding')
  @RequirePermissions('school:branding:read')
  @ApiOperation({ summary: 'Get branding settings for the authenticated school' })
  getBranding(@Req() request: AuthenticatedSchoolRequest) {
    return this.branding.get(request.schoolUser.schoolId);
  }

  @Patch('branding')
  @RequirePermissions('school:branding:update')
  @ApiOperation({ summary: 'Update branding settings for the authenticated school' })
  updateBranding(@Body() input: UpdateBrandingDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.branding.update(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('branding/logo')
  @RequirePermissions('school:branding:update')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 3 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } }, required: ['file'] } })
  @ApiOperation({ summary: 'Upload or replace this school\'s logo' })
  uploadLogo(@UploadedFile() file: UploadedBrandingImage | undefined, @Req() request: AuthenticatedSchoolRequest) {
    return this.branding.uploadAsset(request.schoolUser.schoolId, request.schoolUser.id, 'logo', file);
  }

  @Post('branding/favicon')
  @RequirePermissions('school:branding:update')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 3 * 1024 * 1024, files: 1 } }))
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } }, required: ['file'] } })
  @ApiOperation({ summary: 'Upload or replace this school\'s favicon' })
  uploadFavicon(@UploadedFile() file: UploadedBrandingImage | undefined, @Req() request: AuthenticatedSchoolRequest) {
    return this.branding.uploadAsset(request.schoolUser.schoolId, request.schoolUser.id, 'favicon', file);
  }
}

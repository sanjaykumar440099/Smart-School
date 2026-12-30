import {effectiveModules} from '../navigation/access.js';
import { BadRequestException, Body, ConflictException, Controller, Get, NotFoundException, Patch, Post, Req, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as argon2 from 'argon2';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { UpdateBrandingDto } from './dto/update-branding.dto.js';
import { CreateSchoolMemberDto } from './dto/create-school-member.dto.js';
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

  @Get('dashboard') @RequireModule('dashboard')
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
      userId: request.schoolUser.id,
      permissions: request.schoolUser.permissions,
      enabledModules: await effectiveModules(this.prisma,school.id),
      database: database ? { schemaVersion: database.schemaVersion, initializedAt: database.initializedAt } : null,
      foundation: { createdAt: school.createdAt },
    };
  }

  @Get('members')
  @RequirePermissions('school:members:read')
  @ApiOperation({ summary: 'List current school members and their assigned roles' })
  async members(@Req() request: AuthenticatedSchoolRequest) {
    const members = await this.prisma.schoolMembership.findMany({
      where: { schoolId: request.schoolUser.schoolId },
      select: {
        status: true,
        createdAt: true,
        platformUser: { select: { id: true, email: true, firstName: true, lastName: true, isActive: true } },
        role: { select: { code: true, displayName: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'asc' }],
    });
    return { items: members.map(({ platformUser, role, ...membership }) => ({ ...membership, user: platformUser, role })) };
  }

  @Post('members')
  @RequirePermissions('school:members:manage')
  @ApiOperation({ summary: 'Add a school account with a restricted school role' })
  async addMember(@Body() input: CreateSchoolMemberDto, @Req() request: AuthenticatedSchoolRequest) {
    const email = input.email.trim().toLowerCase();
    const role = await this.prisma.schoolRole.findUnique({
      where: { schoolId_code: { schoolId: request.schoolUser.schoolId, code: input.roleCode } },
      select: { id: true, code: true, displayName: true },
    });
    if (!role) throw new NotFoundException({ code: 'SCHOOL_ROLE_NOT_FOUND', message: 'Select a role defined for this school.' });

    let teacherStaffId: string | undefined;
    if (role.code === 'TEACHER') {
      const matches = await this.tenantDatabases.withSchoolClient(request.schoolUser.schoolId, (client) =>
        client.staffMember.findMany({
          where: { email, type: 'TEACHING', status: 'ACTIVE' },
          select: { id: true },
          take: 2,
        }),
      );
      if (matches.length !== 1) {
        throw new BadRequestException({
          code: matches.length ? 'TEACHER_EMAIL_AMBIGUOUS' : 'TEACHER_PROFILE_REQUIRED',
          message: matches.length
            ? 'Use an email assigned to exactly one active teaching staff profile.'
            : 'Create an active teaching staff profile with this email before adding its Teacher account.',
        });
      }
      teacherStaffId = matches[0]!.id;
      if (input.teacherStaffId && teacherStaffId !== input.teacherStaffId)
        throw new ConflictException('Reload the staff profile before linking.');
    }

    const passwordHash = input.initialPassword
      ? await argon2.hash(input.initialPassword, {
          type: argon2.argon2id,
          memoryCost: 65_536,
          timeCost: 3,
          parallelism: 1,
          hashLength: 32,
        })
      : null;
    try {
      return await this.prisma.$transaction(async (tx) => {
        let user = await tx.platformUser.findUnique({ where: { email } });
        const accountCreated = !user;
        if (user?.platformRole) {
          throw new ConflictException({ code: 'PLATFORM_ACCOUNT_CANNOT_JOIN_SCHOOL', message: 'Platform administrator accounts cannot be added as school members.' });
        }
        if (user?.isActive === false) {
          throw new ConflictException({ code: 'ACCOUNT_INACTIVE', message: 'Reactivate this account before adding it to the school.' });
        }
        if (user && teacherStaffId && input.teacherStaffId && request.schoolUser.role === 'SCHOOL_ADMIN') {
          const schoolId = request.schoolUser.schoolId;
          const existing = await tx.schoolMembership.findUnique({
            where: { platformUserId_schoolId: { platformUserId: user.id, schoolId } },
          });
          if (existing && existing.roleId === role.id && existing.status === 'ACTIVE' && !existing.teacherStaffId) {
            const result = await tx.schoolMembership.updateMany({
              where: { id: existing.id, teacherStaffId: null, roleId: role.id, status: 'ACTIVE' },
              data: { teacherStaffId },
            });
            if (!result.count) throw new ConflictException('Reload the teacher membership.');
            await tx.platformAuditLog.create({data:{
              actorUserId: request.schoolUser.id, schoolId, action:'school.teacher.link',
              entityType:'SchoolMembership', entityId:existing.id, metadata:{teacherStaffId}
            }});
            return { id: existing.id, accountCreated: false, role };
          }
        }
        if (user && await tx.schoolMembership.findUnique({ where: { platformUserId_schoolId: { platformUserId: user.id, schoolId: request.schoolUser.schoolId } }, select: { id: true } })) {
          throw new ConflictException({ code: 'SCHOOL_MEMBER_EXISTS', message: 'This user is already a member of the school.' });
        }
        if (!user) {
          if (!passwordHash) throw new BadRequestException({ code: 'INITIAL_PASSWORD_REQUIRED', message: 'Set an initial password when creating a new school account.' });
          user = await tx.platformUser.create({
            data: {
              email,
              passwordHash,
              mustChangePassword: role.code === 'TEACHER',
              firstName: input.firstName.trim(),
              lastName: input.lastName.trim(),
            },
          });
        }
        const membership = await tx.schoolMembership.create({
          data: { teacherStaffId, platformUserId: user.id, schoolId: request.schoolUser.schoolId, roleId: role.id, status: 'ACTIVE' },
          select: { id: true, status: true, createdAt: true },
        });
        await tx.platformAuditLog.create({
          data: {
            actorUserId: request.schoolUser.id,
            schoolId: request.schoolUser.schoolId,
            action: 'school.member.add',
            entityType: 'SchoolMembership',
            entityId: membership.id,
            metadata: { email, roleCode: role.code },
          },
        });
        return { ...membership, accountCreated, user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName }, role };
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        throw new ConflictException({ code: 'SCHOOL_MEMBER_CONFLICT', message: 'The user or school membership already exists.' });
      }
      throw error;
    }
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

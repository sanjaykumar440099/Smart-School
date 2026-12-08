import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { CreateGuardianLinkDto } from './dto/create-guardian-link.dto.js';
import { CreateLeaveRequestDto } from './dto/create-leave-request.dto.js';
import { ReviewLeaveRequestDto } from './dto/review-leave-request.dto.js';
import { ParentPortalService } from './parent-portal.service.js';

@ApiTags('Parent and student portal')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('portal')
@Controller('school/portal')
export class ParentPortalController {
  constructor(private readonly portal: ParentPortalService) {}

  @Get('family')
  @RequirePermissions('school:portal:read')
  @ApiOperation({ summary: 'Get portal records for guardians linked to this school account' })
  family(@Req() request: AuthenticatedSchoolRequest) {
    return this.portal.family(request.schoolUser.schoolId, request.schoolUser.id);
  }

  @Post('family/leave-requests')
  @RequirePermissions('school:portal:read')
  @ApiOperation({ summary: 'Request leave for a linked child' })
  createLeaveRequest(@Body() input: CreateLeaveRequestDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.portal.createLeaveRequest(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Get('admin/guardians')
  @RequirePermissions('school:portal:manage')
  @ApiOperation({ summary: 'List guardian contacts and linked parent accounts for portal setup' })
  guardians(@Req() request: AuthenticatedSchoolRequest) {
    return this.portal.adminGuardians(request.schoolUser.schoolId);
  }

  @Post('admin/guardian-links')
  @RequirePermissions('school:portal:manage')
  @ApiOperation({ summary: 'Link a parent account to a guardian with a matching email address' })
  linkGuardian(@Body() input: CreateGuardianLinkDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.portal.linkGuardian(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Delete('admin/guardian-links/:linkId')
  @RequirePermissions('school:portal:manage')
  @ApiOperation({ summary: 'Remove a parent account link' })
  unlinkGuardian(@Param('linkId', new ParseUUIDPipe()) linkId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.portal.unlinkGuardian(request.schoolUser.schoolId, request.schoolUser.id, linkId);
  }

  @Get('admin/leave-requests')
  @RequirePermissions('school:portal:manage')
  @ApiOperation({ summary: 'List student leave requests for school review' })
  leaveRequests(@Req() request: AuthenticatedSchoolRequest) {
    return this.portal.adminLeaveRequests(request.schoolUser.schoolId);
  }

  @Post('admin/leave-requests/:requestId/review')
  @RequirePermissions('school:portal:manage')
  @ApiOperation({ summary: 'Approve or reject a parent leave request' })
  reviewLeaveRequest(@Param('requestId', new ParseUUIDPipe()) requestId: string, @Body() input: ReviewLeaveRequestDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.portal.reviewLeaveRequest(request.schoolUser.schoolId, request.schoolUser.id, requestId, input);
  }
}

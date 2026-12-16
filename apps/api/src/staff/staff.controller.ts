import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { AssignSubjectDto } from './dto/assign-subject.dto.js';
import { CreateStaffMemberDto, TeacherEmailDto } from './dto/create-staff-member.dto.js';
import { CreateSubjectDto } from './dto/create-subject.dto.js';
import { StaffQueryDto } from './dto/staff-query.dto.js';
import { StaffService } from './staff.service.js';

@ApiTags('Teacher and staff management')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('staff')
@Controller('school')
export class StaffController {
  constructor(private readonly staff: StaffService) {}

  @Get('staff/summary')
  @RequirePermissions('school:staff:read')
  @ApiOperation({ summary: 'Get teacher, staff, subject, and assignment counts' })
  summary(@Req() request: AuthenticatedSchoolRequest) {
    return this.staff.summary(request.schoolUser.schoolId);
  }

  @Get('subjects')
  @RequirePermissions('school:staff:read')
  @ApiOperation({ summary: 'List the school subject catalog' })
  listSubjects(@Req() request: AuthenticatedSchoolRequest) {
    return this.staff.listSubjects(request.schoolUser.schoolId);
  }

  @Post('subjects')
  @RequirePermissions('school:staff:manage')
  @ApiOperation({ summary: 'Add a subject to the school catalog' })
  createSubject(@Body() input: CreateSubjectDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.staff.createSubject(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Get('staff')
  @RequirePermissions('school:staff:read')
  @ApiOperation({ summary: 'Search and page through teacher and staff records' })
  list(@Query() query: StaffQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.staff.listStaff(request.schoolUser.schoolId, query);
  }

  @Post('staff')
  @RequirePermissions('school:staff:manage')
  @ApiOperation({ summary: 'Create a teaching or non-teaching staff profile' })
  create(@Body() input: CreateStaffMemberDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.staff.createStaff(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Get('staff/:staffId')
  @RequirePermissions('school:staff:read')
  @ApiOperation({ summary: 'Get staff profile and subject assignments' })
  get(@Param('staffId', new ParseUUIDPipe()) staffId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.staff.getStaff(request.schoolUser.schoolId, staffId);
  }

  @Post('staff/:staffId/login-email')
  @RequirePermissions('school:staff:manage', 'school:members:manage')
  setLoginEmail(@Param('staffId', new ParseUUIDPipe()) id: string, @Body() body: TeacherEmailDto, @Req() req: AuthenticatedSchoolRequest) {
    return this.staff.setLoginEmail(req.schoolUser.schoolId, req.schoolUser.id, id, body.email);
  }

  @Post('staff/:staffId/subjects')
  @RequirePermissions('school:staff:manage')
  @ApiOperation({ summary: 'Assign a subject to a teacher for a section and year' })
  assignSubject(
    @Param('staffId', new ParseUUIDPipe()) staffId: string,
    @Body() input: AssignSubjectDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.staff.assignSubject(request.schoolUser.schoolId, request.schoolUser.id, staffId, input);
  }
}

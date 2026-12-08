import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { AttendanceReportQueryDto } from './dto/attendance-report-query.dto.js';
import { StaffAttendanceRosterQueryDto, StudentAttendanceRosterQueryDto } from './dto/attendance-roster-query.dto.js';
import { MarkStaffAttendanceDto, MarkStudentAttendanceDto } from './dto/mark-attendance.dto.js';
import { AttendanceService } from './attendance.service.js';

@ApiTags('Attendance')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('attendance')
@Controller('school/attendance')
export class AttendanceController {
  constructor(private readonly attendance: AttendanceService) {}

  @Get('students/roster')
  @RequirePermissions('school:attendance:read')
  @ApiOperation({ summary: 'Get a section roster with attendance for the selected date' })
  studentRoster(@Query() query: StudentAttendanceRosterQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.attendance.studentRoster(request.schoolUser.schoolId, query);
  }

  @Post('students/mark')
  @RequirePermissions('school:attendance:manage')
  @ApiOperation({ summary: 'Record or update attendance for a section roster' })
  markStudents(@Body() input: MarkStudentAttendanceDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.attendance.markStudents(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Get('staff/roster')
  @RequirePermissions('school:attendance:read')
  @ApiOperation({ summary: 'Get the active staff roster with attendance for the selected date' })
  staffRoster(@Query() query: StaffAttendanceRosterQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.attendance.staffRoster(request.schoolUser.schoolId, query);
  }

  @Post('staff/mark')
  @RequirePermissions('school:attendance:manage')
  @ApiOperation({ summary: 'Record or update attendance for active staff' })
  markStaff(@Body() input: MarkStaffAttendanceDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.attendance.markStaff(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Get('reports')
  @RequirePermissions('school:attendance:read')
  @ApiOperation({ summary: 'Get daily attendance counts for a date range' })
  report(@Query() query: AttendanceReportQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.attendance.report(request.schoolUser.schoolId, query);
  }
}

import { CampusFixDto } from '../attendance/teacher-window.js';
import { TeacherProfileDto } from './teacher-profile.dto.js';
import {
  Body,
  Delete,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  SchoolAccessTokenGuard,
  type AuthenticatedSchoolRequest,
} from '../auth/school-access-token.guard.js';
import {
  RequireModule,
  RequirePermissions,
  SchoolPermissionsGuard,
} from '../auth/school-permissions.guard.js';
import { StudentAttendanceRosterQueryDto } from '../attendance/dto/attendance-roster-query.dto.js';
import { MarkStudentAttendanceDto } from '../attendance/dto/mark-attendance.dto.js';
import { RecordExamMarksDto } from '../examinations/dto/record-exam-marks.dto.js';
import { CreateLearningTaskDto } from '../learning/dto/create-learning-task.dto.js';
import { RecordLearningSubmissionsDto } from '../learning/dto/record-learning-submissions.dto.js';
import { TeacherPortalService } from './teacher-portal.service.js';

@ApiTags('Teacher portal')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@Controller('school/teacher')
export class TeacherPortalController {
  constructor(private readonly teacher: TeacherPortalService) {}

  @Get('check-in')
  @RequireModule('attendance')
  @RequirePermissions('school:teacher:portal:read')
  checkInStatus(@Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.selfAttendance(request.schoolUser, false);
  }

  @Post('check-in')
  @RequireModule('attendance')
  @RequirePermissions('school:teacher:portal:read')
  checkIn(@Body() fix: CampusFixDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.selfAttendance(request.schoolUser, true, fix);
  }

  @Get('bulletin')
  @RequireModule('communications')
  @RequirePermissions('school:teacher:portal:read')
  @ApiOperation({
    summary: 'Read personal notifications, published announcements and school calendar for assigned sections',
  })
  bulletin(@Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.bulletin(request.schoolUser);
  }

  @Get('materials')
  @RequireModule('learning')
  @RequirePermissions('school:teacher:learning:manage')
  @ApiOperation({ summary: 'Read learning materials for assigned subjects and sections' })
  materials(@Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.materials(request.schoolUser);
  }

  @Put('homework/:taskId')
  @RequireModule('learning')
  @RequirePermissions('school:teacher:learning:manage')
  @ApiOperation({ summary: 'Update own draft without changing its teaching assignment' })
  edit(
    @Param('taskId', ParseUUIDPipe) id: string,
    @Body() input: CreateLearningTaskDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.teacher.draft(request.schoolUser, id, input);
  }

  @Delete('homework/:taskId')
  @RequireModule('learning')
  @RequirePermissions('school:teacher:learning:manage')
  @ApiOperation({ summary: 'Delete own draft before publication' })
  remove(@Param('taskId', ParseUUIDPipe) id: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.draft(request.schoolUser, id);
  }

  @Put('profile')
  @RequireModule('staff')
  @RequirePermissions('school:teacher:portal:read')
  @ApiOperation({ summary: 'Change only your school display name' })
  profile(@Body() input: TeacherProfileDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.profile(request.schoolUser, input.displayName.trim());
  }

  @Get('overview')
  @RequireModule('staff')
  @RequirePermissions('school:teacher:portal:read')
  @ApiOperation({ summary: 'Get a teacher profile and assigned class subjects' })
  overview(@Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.overview(
      request.schoolUser.schoolId,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      request.schoolUser.id,
    );
  }

  @Get('attendance/roster')
  @RequireModule('attendance')
  @RequirePermissions('school:teacher:attendance:manage')
  @ApiOperation({ summary: 'Get attendance for an assigned class section' })
  attendanceRoster(
    @Query() query: StudentAttendanceRosterQueryDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.teacher.attendanceRoster(
      request.schoolUser.schoolId,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      query,
    );
  }

  @Post('attendance')
  @RequireModule('attendance')
  @RequirePermissions('school:teacher:attendance:manage')
  @ApiOperation({ summary: 'Record attendance for an assigned class section' })
  markAttendance(@Body() input: MarkStudentAttendanceDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.markAttendance(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      input,
    );
  }

  @Get('homework')
  @RequireModule('learning')
  @RequirePermissions('school:teacher:learning:manage')
  @ApiOperation({ summary: 'List homework tasks for assigned subjects and sections' })
  homework(@Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.homework(
      request.schoolUser.schoolId,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      request.schoolUser.id,
    );
  }

  @Post('homework')
  @RequireModule('learning')
  @RequirePermissions('school:teacher:learning:manage')
  @ApiOperation({ summary: 'Create homework for an assigned subject and section' })
  createHomework(@Body() input: CreateLearningTaskDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.createHomework(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      input,
    );
  }

  @Post('homework/:taskId/publish')
  @RequireModule('learning')
  @RequirePermissions('school:teacher:learning:manage')
  @ApiOperation({ summary: 'Publish homework to its active class roster' })
  publishHomework(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.teacher.publishHomework(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      taskId,
    );
  }

  @Get('homework/:taskId/submissions')
  @RequireModule('learning')
  @RequirePermissions('school:teacher:learning:manage')
  @ApiOperation({ summary: 'View homework submission status for an assigned class' })
  homeworkSubmissions(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.teacher.homeworkSubmissions(
      request.schoolUser.schoolId,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      taskId,
    );
  }

  @Put('homework/:taskId/submissions')
  @RequireModule('learning')
  @RequirePermissions('school:teacher:learning:manage')
  @ApiOperation({ summary: 'Record submission statuses, scores, and feedback for an assigned class' })
  recordHomeworkSubmissions(
    @Param('taskId', ParseUUIDPipe) taskId: string,
    @Body() input: RecordLearningSubmissionsDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.teacher.recordHomeworkSubmissions(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      taskId,
      input,
    );
  }

  @Get('exams')
  @RequireModule('examinations')
  @RequirePermissions('school:teacher:exams:manage')
  @ApiOperation({ summary: 'List unfinished exam schedules for assigned subjects and sections' })
  examSchedules(@Req() request: AuthenticatedSchoolRequest) {
    return this.teacher.examSchedules(
      request.schoolUser.schoolId,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
    );
  }

  @Get('exams/:scheduleId/marks')
  @RequireModule('examinations')
  @RequirePermissions('school:teacher:exams:manage')
  @ApiOperation({ summary: 'Get the student marks roster for an assigned exam schedule' })
  examMarksRoster(
    @Param('scheduleId', ParseUUIDPipe) scheduleId: string,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.teacher.examMarksRoster(
      request.schoolUser.schoolId,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      scheduleId,
    );
  }

  @Post('exams/:scheduleId/marks')
  @RequireModule('examinations')
  @RequirePermissions('school:teacher:exams:manage')
  @ApiOperation({ summary: 'Record marks for an assigned exam schedule' })
  recordExamMarks(
    @Param('scheduleId', ParseUUIDPipe) scheduleId: string,
    @Body() input: RecordExamMarksDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.teacher.recordExamMarks(
      request.schoolUser.schoolId,
      request.schoolUser.id,
      request.schoolUser.teacherStaffId,
      request.schoolUser.role,
      scheduleId,
      input,
    );
  }
}

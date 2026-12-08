import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { CreateExaminationDto } from './dto/create-examination.dto.js';
import { CreateExamScheduleDto, ReportCardQueryDto } from './dto/create-exam-schedule.dto.js';
import { ExaminationGradeBandsDto, RecordExamMarksDto } from './dto/record-exam-marks.dto.js';
import { ExaminationsService } from './examinations.service.js';

@ApiTags('Examinations')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('examinations')
@Controller('school/examinations')
export class ExaminationsController {
  constructor(private readonly examinations: ExaminationsService) {}

  @Get()
  @RequirePermissions('school:exams:read')
  @ApiOperation({ summary: 'Get exam workspace setup and examinations' })
  overview(@Req() request: AuthenticatedSchoolRequest) {
    return this.examinations.overview(request.schoolUser.schoolId);
  }

  @Post()
  @RequirePermissions('school:exams:manage')
  @ApiOperation({ summary: 'Create an examination and its default grading bands' })
  create(@Body() input: CreateExaminationDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.examinations.create(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Get(':examinationId/schedules')
  @RequirePermissions('school:exams:read')
  @ApiOperation({ summary: 'List examination schedules' })
  schedules(@Param('examinationId', new ParseUUIDPipe()) examinationId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.examinations.listSchedules(request.schoolUser.schoolId, examinationId);
  }

  @Post(':examinationId/schedules')
  @RequirePermissions('school:exams:manage')
  @ApiOperation({ summary: 'Schedule a subject examination for a section' })
  createSchedule(@Param('examinationId', new ParseUUIDPipe()) examinationId: string, @Body() input: CreateExamScheduleDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.examinations.createSchedule(request.schoolUser.schoolId, request.schoolUser.id, examinationId, input);
  }

  @Get('schedules/:scheduleId/marks')
  @RequirePermissions('school:exams:read')
  @ApiOperation({ summary: 'Get a scheduled subject and its active student roster' })
  marksRoster(@Param('scheduleId', new ParseUUIDPipe()) scheduleId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.examinations.marksRoster(request.schoolUser.schoolId, scheduleId);
  }

  @Post('schedules/:scheduleId/marks')
  @RequirePermissions('school:exams:manage')
  @ApiOperation({ summary: 'Record or update student marks for a scheduled subject' })
  recordMarks(@Param('scheduleId', new ParseUUIDPipe()) scheduleId: string, @Body() input: RecordExamMarksDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.examinations.recordMarks(request.schoolUser.schoolId, request.schoolUser.id, scheduleId, input);
  }

  @Put(':examinationId/grade-bands')
  @RequirePermissions('school:exams:manage')
  @ApiOperation({ summary: 'Configure percentage thresholds for examination grades' })
  gradeBands(@Param('examinationId', new ParseUUIDPipe()) examinationId: string, @Body() input: ExaminationGradeBandsDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.examinations.updateGradeBands(request.schoolUser.schoolId, request.schoolUser.id, examinationId, input);
  }

  @Post(':examinationId/complete')
  @RequirePermissions('school:exams:manage')
  @ApiOperation({ summary: 'Finalize an examination after every active roster is marked' })
  complete(@Param('examinationId', new ParseUUIDPipe()) examinationId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.examinations.complete(request.schoolUser.schoolId, request.schoolUser.id, examinationId);
  }

  @Get(':examinationId/report-cards')
  @RequirePermissions('school:exams:read')
  @ApiOperation({ summary: 'Get section report cards and performance summary' })
  reportCards(@Param('examinationId', new ParseUUIDPipe()) examinationId: string, @Query() query: ReportCardQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.examinations.reportCards(request.schoolUser.schoolId, examinationId, query.sectionId);
  }
}

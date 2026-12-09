import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { CreateScheduledReportDto } from './dto/create-scheduled-report.dto.js';
import { AnalyticsQueryDto } from './dto/analytics-query.dto.js';
import { UpdateScheduledReportDto } from './dto/update-scheduled-report.dto.js';
import { UpdateScheduledReportEmailDto } from './dto/update-scheduled-report-email.dto.js';
import { SchoolAnalyticsService } from './analytics.service.js';
import { SchoolAnalyticsInsightsService } from './analytics-insights.service.js';
import { SchoolScheduledReportsService } from './scheduled-reports.service.js';

@ApiTags('Analytics')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('analytics')
@RequirePermissions('school:analytics:read')
@Controller('school/analytics')
export class SchoolAnalyticsController {
  constructor(
    private readonly analytics: SchoolAnalyticsService,
    private readonly insights: SchoolAnalyticsInsightsService,
    private readonly scheduledReports: SchoolScheduledReportsService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'Get tenant-scoped school analytics for a date range' })
  summary(@Query() query: AnalyticsQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.analytics.summary(request.schoolUser.schoolId, query);
  }

  @Get('insights/status')
  @ApiOperation({ summary: 'Check whether AI analytics insights are enabled' })
  insightStatus() {
    return this.insights.status();
  }

  @Get('insights')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Generate evidence-linked insights from aggregate school metrics' })
  generateInsights(@Query() query: AnalyticsQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.insights.generate(request.schoolUser.schoolId, query);
  }

  @Get('schedules')
  @ApiOperation({ summary: 'List scheduled analytics reports and recent runs' })
  schedules(@Req() request: AuthenticatedSchoolRequest) {
    return this.scheduledReports.list(request.schoolUser.schoolId);
  }

  @Get('schedules/email-capabilities')
  @ApiOperation({ summary: 'Check whether report-ready emails can be delivered' })
  scheduleEmailCapabilities() {
    return this.scheduledReports.emailCapabilities();
  }

  @Post('schedules')
  @RequirePermissions('school:analytics:manage')
  @ApiOperation({ summary: 'Create a weekly or monthly analytics report schedule' })
  createSchedule(@Body() input: CreateScheduledReportDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.scheduledReports.create(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Patch('schedules/:reportId')
  @RequirePermissions('school:analytics:manage')
  @ApiOperation({ summary: 'Pause or resume an analytics report schedule' })
  setScheduleActive(
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Body() input: UpdateScheduledReportDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.scheduledReports.setActive(request.schoolUser.schoolId, reportId, input.isActive);
  }

  @Patch('schedules/:reportId/email-delivery')
  @RequirePermissions('school:analytics:manage')
  @ApiOperation({ summary: 'Enable or disable report-ready email notifications' })
  setScheduleEmailDelivery(
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Body() input: UpdateScheduledReportEmailDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.scheduledReports.setEmailDelivery(request.schoolUser.schoolId, reportId, input.emailDeliveryEnabled);
  }

  @Post('schedules/:reportId/run')
  @RequirePermissions('school:analytics:manage')
  @ApiOperation({ summary: 'Queue an immediate scheduled analytics report run' })
  runNow(@Param('reportId', ParseUUIDPipe) reportId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.scheduledReports.runNow(request.schoolUser.schoolId, reportId);
  }

  @Get('schedules/:reportId/runs/:runId/download')
  @ApiOperation({ summary: 'Download a completed analytics report as CSV' })
  async downloadRun(
    @Param('reportId', ParseUUIDPipe) reportId: string,
    @Param('runId', ParseUUIDPipe) runId: string,
    @Req() request: AuthenticatedSchoolRequest,
    @Res() response: Response,
  ) {
    const result = await this.scheduledReports.download(request.schoolUser.schoolId, reportId, runId);
    const fileName = result.fileName.replace(/[^a-zA-Z0-9._-]/g, '_');
    response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    response.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    response.send(`\uFEFF${result.csvContent}`);
  }
}

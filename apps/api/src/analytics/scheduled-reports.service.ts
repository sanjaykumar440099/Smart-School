import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { nextScheduledReportAt, type ScheduledReportRule } from '@smart-school/reporting/schedules';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateScheduledReportDto } from './dto/create-scheduled-report.dto.js';

const MAX_ACTIVE_SCHEDULES_PER_SCHOOL = 20;

function isMailDeliveryConfigured(): boolean {
  const transport = (process.env.MAIL_TRANSPORT ?? (process.env.NODE_ENV === 'production' ? '' : 'file')).trim().toLowerCase();
  const from = process.env.MAIL_FROM?.trim();
  if (transport === 'file') return process.env.NODE_ENV !== 'production';
  if (transport === 'smtp') return Boolean(from && process.env.SMTP_URL?.trim());
  if (transport === 'resend') return Boolean(from && process.env.RESEND_API_KEY?.trim());
  return false;
}

@Injectable()
export class SchoolScheduledReportsService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  list(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.scheduledReport.findMany({
        orderBy: [{ isActive: 'desc' }, { nextRunAt: 'asc' }],
        include: {
          runs: {
            orderBy: { queuedAt: 'desc' },
            take: 10,
            select: {
              id: true,
              status: true,
              periodStart: true,
              periodEnd: true,
              fileName: true,
              errorMessage: true,
              emailStatus: true,
              emailSentAt: true,
              queuedAt: true,
              completedAt: true,
            },
          },
        },
      }),
    );
  }

  emailCapabilities() {
    return { emailDeliveryAvailable: isMailDeliveryConfigured() };
  }

  async create(schoolId: string, actorUserId: string, input: CreateScheduledReportDto) {
    if (!input.name.trim()) {
      throw new BadRequestException({ code: 'INVALID_REPORT_SCHEDULE', message: 'Enter a name for the report schedule.' });
    }
    if (input.emailDeliveryEnabled && !isMailDeliveryConfigured()) {
      throw new BadRequestException({ code: 'REPORT_EMAIL_NOT_CONFIGURED', message: 'Report email delivery is not configured for this deployment.' });
    }
    const rule = this.toRule(input);
    const now = new Date();
    let nextRunAt: Date;
    try {
      nextRunAt = nextScheduledReportAt(rule, now);
    } catch (error) {
      throw new BadRequestException({ code: 'INVALID_REPORT_SCHEDULE', message: this.errorMessage(error) });
    }

    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const activeCount = await client.scheduledReport.count({ where: { isActive: true } });
      if (activeCount >= MAX_ACTIVE_SCHEDULES_PER_SCHOOL) {
        throw new ConflictException({ code: 'REPORT_SCHEDULE_LIMIT', message: 'This school has reached its active report schedule limit.' });
      }
      return client.scheduledReport.create({
        data: {
          name: input.name.trim(),
          frequency: input.frequency,
          reportPeriodDays: input.reportPeriodDays,
          dayOfWeek: input.frequency === 'WEEKLY' ? input.dayOfWeek : null,
          dayOfMonth: input.frequency === 'MONTHLY' ? input.dayOfMonth : null,
          timeOfDay: input.timeOfDay,
          timezone: input.timezone,
          emailDeliveryEnabled: input.emailDeliveryEnabled ?? false,
          nextRunAt,
          createdBy: actorUserId,
        },
      });
    });
  }

  async setActive(schoolId: string, reportId: string, isActive: boolean) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const report = await client.scheduledReport.findUnique({ where: { id: reportId } });
      if (!report) throw new NotFoundException({ code: 'REPORT_SCHEDULE_NOT_FOUND', message: 'The report schedule was not found.' });
      if (report.isActive === isActive) return report;

      let nextRunAt = report.nextRunAt;
      if (isActive) {
        try {
          nextRunAt = nextScheduledReportAt(report, new Date());
        } catch (error) {
          throw new BadRequestException({ code: 'INVALID_REPORT_SCHEDULE', message: this.errorMessage(error) });
        }
      }
      return client.scheduledReport.update({ where: { id: reportId }, data: { isActive, nextRunAt } });
    });
  }

  async setEmailDelivery(schoolId: string, reportId: string, emailDeliveryEnabled: boolean) {
    if (emailDeliveryEnabled && !isMailDeliveryConfigured()) {
      throw new BadRequestException({ code: 'REPORT_EMAIL_NOT_CONFIGURED', message: 'Report email delivery is not configured for this deployment.' });
    }
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const report = await client.scheduledReport.findUnique({ where: { id: reportId } });
      if (!report) throw new NotFoundException({ code: 'REPORT_SCHEDULE_NOT_FOUND', message: 'The report schedule was not found.' });
      if (report.emailDeliveryEnabled === emailDeliveryEnabled) return report;
      return client.scheduledReport.update({ where: { id: reportId }, data: { emailDeliveryEnabled } });
    });
  }

  async runNow(schoolId: string, reportId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const report = await client.scheduledReport.findUnique({ where: { id: reportId } });
      if (!report) throw new NotFoundException({ code: 'REPORT_SCHEDULE_NOT_FOUND', message: 'The report schedule was not found.' });
      if (!report.isActive) {
        throw new ConflictException({ code: 'REPORT_SCHEDULE_PAUSED', message: 'Resume this schedule before requesting a report run.' });
      }

      const activeRun = await client.scheduledReportRun.findFirst({
        where: { scheduledReportId: reportId, status: { in: ['QUEUED', 'RUNNING'] } },
        select: { id: true },
      });
      if (activeRun) {
        throw new ConflictException({ code: 'REPORT_RUN_IN_PROGRESS', message: 'This report already has a queued or running report.' });
      }

      const queuedAt = new Date();
      await client.scheduledReport.update({ where: { id: reportId }, data: { nextRunAt: queuedAt } });
      return { scheduledReportId: reportId, queuedAt };
    });
  }

  async download(schoolId: string, reportId: string, runId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const run = await client.scheduledReportRun.findFirst({
        where: { id: runId, scheduledReportId: reportId },
        select: { status: true, fileName: true, csvContent: true },
      });
      if (!run) throw new NotFoundException({ code: 'REPORT_RUN_NOT_FOUND', message: 'The report run was not found.' });
      if (run.status !== 'SUCCEEDED' || run.csvContent === null || run.fileName === null) {
        throw new ConflictException({ code: 'REPORT_RUN_NOT_READY', message: 'The report file is not ready to download.' });
      }
      return { fileName: run.fileName, csvContent: run.csvContent };
    });
  }

  private toRule(input: CreateScheduledReportDto): ScheduledReportRule {
    if (input.frequency === 'WEEKLY' && (input.dayOfWeek === undefined || input.dayOfMonth !== undefined)) {
      throw new BadRequestException({ code: 'INVALID_REPORT_SCHEDULE', message: 'Choose a weekday for a weekly report.' });
    }
    if (input.frequency === 'MONTHLY' && (input.dayOfMonth === undefined || input.dayOfWeek !== undefined)) {
      throw new BadRequestException({ code: 'INVALID_REPORT_SCHEDULE', message: 'Choose a day of the month for a monthly report.' });
    }
    return {
      frequency: input.frequency,
      dayOfWeek: input.dayOfWeek ?? null,
      dayOfMonth: input.dayOfMonth ?? null,
      timeOfDay: input.timeOfDay,
      timezone: input.timezone,
    };
  }

  private errorMessage(error: unknown): string {
    return error instanceof Error ? error.message : 'The report schedule is invalid.';
  }
}

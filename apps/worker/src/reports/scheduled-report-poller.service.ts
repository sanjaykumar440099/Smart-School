import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { MailError, Mailer } from '@nestjs/mail';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as SchoolPrismaClient } from '@smart-school/database-clients/school';
import { analyticsSummaryCsv, buildSchoolAnalyticsSummary, localDateString, resolveAnalyticsPeriod, shiftDate } from '@smart-school/reporting/analytics';
import { nextScheduledReportAt } from '@smart-school/reporting/schedules';
import { LocalEncryptedSecretStore } from '@smart-school/secret-store';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { isReportMailConfigured } from './mail-transport.js';

const PAGE_SIZE = 50;
const MAX_RUNS_PER_SCHOOL_PER_POLL = 4;
const REPORT_RETENTION_DAYS = 180;
const MAX_EMAIL_DELIVERIES_PER_SCHOOL_PER_POLL = 10;
const EMAIL_DELIVERY_LEASE_MS = 10 * 60_000;
const MAX_EMAIL_DELIVERY_ATTEMPTS = 5;

@Injectable()
export class ScheduledReportPollerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ScheduledReportPollerService.name);
  private readonly secrets = new LocalEncryptedSecretStore();
  private timer?: NodeJS.Timeout;
  private active = false;
  private stopped = false;
  private readonly lastRetentionCleanupBySchool = new Map<string, number>();

  constructor(
    private readonly platform: PlatformPrismaService,
    private readonly mailer: Mailer,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.poll(), 30_000);
    this.timer.unref();
    void this.poll();
  }

  onModuleDestroy(): void {
    this.stopped = true;
    if (this.timer) clearInterval(this.timer);
  }

  private async poll(): Promise<void> {
    if (this.active || this.stopped) return;
    this.active = true;
    try {
      await this.processActiveSchools();
    } catch {
      this.logger.error('Scheduled report polling failed.');
    } finally {
      this.active = false;
    }
  }

  private async processActiveSchools(): Promise<void> {
    let afterSchoolId: string | undefined;
    while (!this.stopped) {
      const schools = await this.platform.school.findMany({
        where: {
          status: 'ACTIVE',
          modules: { some: { moduleCode: 'analytics', enabled: true } },
          ...(afterSchoolId ? { id: { gt: afterSchoolId } } : {}),
        },
        orderBy: { id: 'asc' },
        take: PAGE_SIZE,
        select: { id: true, databaseSecretRef: true },
      });
      if (!schools.length) return;

      for (const school of schools) {
        if (this.stopped) return;
        try {
          await this.processSchool(school.id, school.databaseSecretRef);
        } catch {
          this.logger.warn(`Scheduled reports could not be processed for school ${school.id}.`);
        }
      }

      if (schools.length < PAGE_SIZE) return;
      afterSchoolId = schools[schools.length - 1].id;
    }
  }

  private async processSchool(schoolId: string, secretRef: string): Promise<void> {
    const credentials = await this.secrets.get(secretRef);
    const client = new SchoolPrismaClient({
      adapter: new PrismaPg({ connectionString: credentials.connectionString, max: 2, connectionTimeoutMillis: 5_000 }),
    });
    try {
      await client.$connect();
      await this.recoverInterruptedRuns(client);
      await this.cleanupOldRuns(schoolId, client);
      for (let attempt = 0; attempt < MAX_RUNS_PER_SCHOOL_PER_POLL; attempt += 1) {
        const completed = await this.runOneDueReport(client);
        if (!completed) break;
      }
      await this.processPendingReportEmails(schoolId, client);
    } finally {
      await client.$disconnect();
    }
  }

  private async recoverInterruptedRuns(client: SchoolPrismaClient): Promise<void> {
    const cutoff = new Date(Date.now() - 30 * 60_000);
    await client.scheduledReportRun.updateMany({
      where: { status: 'RUNNING', startedAt: { lt: cutoff } },
      data: {
        status: 'FAILED',
        errorCode: 'WORKER_INTERRUPTED',
        errorMessage: 'The report worker stopped before saving this run. Queue a new run to retry.',
        completedAt: new Date(),
      },
    });
  }

  private async cleanupOldRuns(schoolId: string, client: SchoolPrismaClient): Promise<void> {
    const now = Date.now();
    if (now - (this.lastRetentionCleanupBySchool.get(schoolId) ?? 0) < 24 * 60 * 60_000) return;
    const cutoff = new Date(now - REPORT_RETENTION_DAYS * 86_400_000);
    await client.scheduledReportRun.deleteMany({ where: { queuedAt: { lt: cutoff } } });
    this.lastRetentionCleanupBySchool.set(schoolId, now);
  }

  private async runOneDueReport(client: SchoolPrismaClient): Promise<boolean> {
    const now = new Date();
    const schedule = await client.scheduledReport.findFirst({
      where: { isActive: true, nextRunAt: { lte: now } },
      orderBy: [{ nextRunAt: 'asc' }, { id: 'asc' }],
    });
    if (!schedule) return false;

    let nextRunAt: Date;
    let period;
    try {
      nextRunAt = nextScheduledReportAt(schedule, now);
      const yesterday = shiftDate(localDateString(now, schedule.timezone), -1);
      period = resolveAnalyticsPeriod({
        from: shiftDate(yesterday, -(schedule.reportPeriodDays - 1)),
        to: yesterday,
        timezone: schedule.timezone,
      }, now);
    } catch {
      await client.scheduledReport.updateMany({ where: { id: schedule.id, isActive: true }, data: { isActive: false } });
      this.logger.warn(`Disabled invalid scheduled report ${schedule.id}.`);
      return true;
    }

    const run = await client.$transaction(async (tx) => {
      const claim = await tx.scheduledReport.updateMany({
        where: { id: schedule.id, isActive: true, nextRunAt: { lte: now } },
        data: { nextRunAt, lastRunAt: now },
      });
      if (claim.count !== 1) return null;
      return tx.scheduledReportRun.create({
        data: {
          scheduledReportId: schedule.id,
          status: 'RUNNING',
          periodStart: new Date(`${period.from}T00:00:00.000Z`),
          periodEnd: new Date(`${period.to}T00:00:00.000Z`),
          startedAt: now,
        },
        select: { id: true },
      });
    });
    if (!run) return false;

    try {
      const summary = await buildSchoolAnalyticsSummary(client, period);
      const csvContent = analyticsSummaryCsv(summary);
      if (Buffer.byteLength(csvContent, 'utf8') > 2 * 1024 * 1024) {
        throw new Error('REPORT_FILE_TOO_LARGE');
      }
      const fileName = `school-analytics-${period.from}-to-${period.to}.csv`;
      await client.scheduledReportRun.update({
        where: { id: run.id },
        data: {
          status: 'SUCCEEDED',
          fileName,
          csvContent,
          completedAt: new Date(),
          errorCode: null,
          errorMessage: null,
          emailStatus: schedule.emailDeliveryEnabled ? 'PENDING' : 'NOT_REQUESTED',
          nextEmailAttemptAt: schedule.emailDeliveryEnabled ? new Date() : null,
        },
      });
      return true;
    } catch {
      await client.scheduledReportRun.update({
        where: { id: run.id },
        data: {
          status: 'FAILED',
          errorCode: 'REPORT_GENERATION_FAILED',
          errorMessage: 'Report generation failed. Queue another run or contact support.',
          completedAt: new Date(),
        },
      });
      this.logger.warn(`Scheduled report run ${run.id} failed for school database.`);
      return true;
    }
  }

  private async processPendingReportEmails(schoolId: string, client: SchoolPrismaClient): Promise<void> {
    const due = await client.scheduledReportRun.findMany({
      where: {
        status: 'SUCCEEDED',
        emailStatus: 'PENDING',
        nextEmailAttemptAt: { lte: new Date() },
      },
      orderBy: [{ nextEmailAttemptAt: 'asc' }, { id: 'asc' }],
      take: MAX_EMAIL_DELIVERIES_PER_SCHOOL_PER_POLL,
      select: { id: true },
    });

    for (const candidate of due) {
      const now = new Date();
      const claim = await client.scheduledReportRun.updateMany({
        where: {
          id: candidate.id,
          status: 'SUCCEEDED',
          emailStatus: 'PENDING',
          nextEmailAttemptAt: { lte: now },
        },
        data: {
          emailAttempts: { increment: 1 },
          nextEmailAttemptAt: new Date(now.getTime() + EMAIL_DELIVERY_LEASE_MS),
        },
      });
      if (claim.count !== 1) continue;

      const run = await client.scheduledReportRun.findUnique({
        where: { id: candidate.id },
        select: {
          id: true,
          emailAttempts: true,
          scheduledReport: { select: { createdBy: true, emailDeliveryEnabled: true } },
        },
      });
      if (!run) continue;

      if (!run.scheduledReport.emailDeliveryEnabled) {
        await this.finishEmailDelivery(client, run.id, 'FAILED', 'EMAIL_NOT_ENABLED');
        continue;
      }
      if (!isReportMailConfigured()) {
        await this.finishEmailDelivery(client, run.id, 'FAILED', 'MAIL_NOT_CONFIGURED');
        continue;
      }

      const membership = await this.platform.schoolMembership.findFirst({
        where: {
          schoolId,
          platformUserId: run.scheduledReport.createdBy,
          status: 'ACTIVE',
          platformUser: { is: { isActive: true } },
          role: {
            is: {
              permissions: {
                some: { permission: { is: { code: 'school:analytics:read' } } },
              },
            },
          },
        },
        select: { platformUser: { select: { email: true } } },
      });
      const email = membership?.platformUser.email;
      if (!email) {
        await this.finishEmailDelivery(client, run.id, 'FAILED', 'RECIPIENT_ACCESS_REVOKED');
        continue;
      }

      try {
        const result = await this.mailer.send({
          to: email,
          subject: 'Your school analytics report is ready',
          text: 'A scheduled analytics report is ready in your Smart School account. Sign in and open School Reports → Analytics & reports to review the run and download its CSV. The report is not attached to this email.',
          idempotencyKey: `school-analytics-run-${run.id}`,
          retry: false,
        });
        if (!result.accepted.includes(email)) throw new Error('MAIL_RECIPIENT_NOT_ACCEPTED');
        await this.finishEmailDelivery(client, run.id, 'SENT');
      } catch (error) {
        const permanentFailure = error instanceof MailError && error.permanent;
        const exhausted = run.emailAttempts >= MAX_EMAIL_DELIVERY_ATTEMPTS;
        const errorCode = permanentFailure ? 'EMAIL_REJECTED' : exhausted ? 'EMAIL_ATTEMPTS_EXHAUSTED' : 'EMAIL_TEMPORARY_FAILURE';
        if (permanentFailure || exhausted) {
          await this.finishEmailDelivery(client, run.id, 'FAILED', errorCode);
        } else {
          const retryDelays = [60_000, 5 * 60_000, 15 * 60_000, 60 * 60_000];
          const delay = retryDelays[Math.min(run.emailAttempts - 1, retryDelays.length - 1)];
          await client.scheduledReportRun.update({
            where: { id: run.id },
            data: {
              emailStatus: 'PENDING',
              emailErrorCode: errorCode,
              nextEmailAttemptAt: new Date(Date.now() + delay),
            },
          });
        }
        this.logger.warn(`Report-ready email for run ${run.id} was not delivered (${errorCode}).`);
      }
    }
  }

  private async finishEmailDelivery(
    client: SchoolPrismaClient,
    runId: string,
    status: 'SENT' | 'FAILED',
    errorCode?: string,
  ): Promise<void> {
    await client.scheduledReportRun.update({
      where: { id: runId },
      data: {
        emailStatus: status,
        emailSentAt: status === 'SENT' ? new Date() : null,
        emailErrorCode: errorCode ?? null,
        nextEmailAttemptAt: null,
      },
    });
  }
}

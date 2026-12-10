import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { DatabaseProvisionerService } from './database-provisioner.service.js';

@Injectable()
export class ProvisioningPollerService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(ProvisioningPollerService.name);
  private timer?: NodeJS.Timeout;
  private active = false;
  private stopped = false;

  constructor(
    private readonly prisma: PlatformPrismaService,
    private readonly provisioner: DatabaseProvisionerService,
  ) {}

  async onModuleInit(): Promise<void> {
    const staleBefore = new Date(Date.now() - 2 * 60_000);
    await this.prisma.provisioningJob.updateMany({
      where: {
        status: 'RUNNING',
        OR: [
          { heartbeatAt: { lt: staleBefore } },
          { heartbeatAt: null, startedAt: { lt: staleBefore } },
        ],
      },
      data: {
        status: 'QUEUED',
        queuedAt: new Date(),
        heartbeatAt: null,
        errorCode: 'WORKER_RESTART_RECOVERY',
        errorMessage: 'A previous worker stopped before completing this job.',
      },
    });
    this.timer = setInterval(() => void this.poll(), 2_000);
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
      await this.runOne();
    } catch {
      this.logger.error('Provisioning queue poll failed.');
    } finally {
      this.active = false;
    }
  }

  private async runOne(): Promise<void> {
    const job = await this.prisma.provisioningJob.findFirst({
      where: { status: 'QUEUED', queuedAt: { lte: new Date() } },
      orderBy: { queuedAt: 'asc' },
      include: { school: { select: { id: true, databaseName: true, databaseSecretRef: true } } },
    });
    if (!job) return;

    const now = new Date();
    const claimed = await this.prisma.provisioningJob.updateMany({
      where: { id: job.id, status: 'QUEUED' },
      data: { status: 'RUNNING', attemptCount: { increment: 1 }, startedAt: now, heartbeatAt: now },
    });
    if (claimed.count !== 1) return;

    const heartbeat = setInterval(() => {
      void this.prisma.provisioningJob.updateMany({
        where: { id: job.id, status: 'RUNNING' },
        data: { heartbeatAt: new Date() },
      }).catch(() => this.logger.warn(`Could not refresh provisioning heartbeat for job ${job.id}.`));
    }, 30_000);
    heartbeat.unref();
    try {
      await this.provisioner.provision(job.school, job.id);
      this.logger.log(`School database provisioned for job ${job.id}.`);
    } catch (error) {
      const attempt = job.attemptCount + 1;
      const canRetry = attempt < 3;
      const delayMilliseconds = attempt * 30_000;
      const detail = this.safeError(error);
      await this.prisma.provisioningJob.update({
        where: { id: job.id },
        data: {
          status: canRetry ? 'QUEUED' : 'FAILED',
          queuedAt: canRetry ? new Date(Date.now() + delayMilliseconds) : now,
          heartbeatAt: null,
          finishedAt: canRetry ? null : now,
          errorCode: 'DATABASE_PROVISIONING_FAILED',
          errorMessage: `Provisioning attempt failed: ${detail}`.slice(0, 500),
        },
      });
      this.logger.error(`School database provisioning failed for job ${job.id}; attempt ${attempt}: ${detail}`);
    } finally {
      clearInterval(heartbeat);
    }
  }

  private safeError(error: unknown): string {
    const message = error instanceof Error ? error.message : 'Unknown provisioning failure.';
    const sanitized = message
      .replace(/postgres(?:ql)?:\/\/[^\s/@]+:[^\s/@]+@/gi, 'postgresql://[redacted]@')
      .replace(/password\s*[=:]\s*[^,\s]+/gi, 'password=[redacted]')
      .replace(/[\r\n\t]+/g, ' ');
    return sanitized.length > 300 ? `…${sanitized.slice(-299)}` : sanitized;
  }
}

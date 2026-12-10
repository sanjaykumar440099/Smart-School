import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlatformAccessTokenGuard } from '../auth/platform-access-token.guard.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';

@ApiTags('Platform administration')
@ApiBearerAuth()
@UseGuards(PlatformAccessTokenGuard)
@Controller('platform')
export class PlatformDashboardController {
  constructor(private readonly prisma: PlatformPrismaService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Get platform school and provisioning totals' })
  async dashboard() {
    const now = new Date();
    const months = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 5 + i, 1)));
    const [totalSchools, activeSchools, provisioning, failedProvisioning, inactiveSchools, active, pending, ...growth] = await this.prisma.$transaction([
      this.prisma.school.count(),
      this.prisma.school.count({ where: { status: 'ACTIVE' } }),
      this.prisma.provisioningJob.count({ where: { status: { in: ['QUEUED', 'RUNNING'] } } }),
      this.prisma.provisioningJob.count({ where: { status: 'FAILED' } }),
      this.prisma.school.count({ where: { status: { in: ['SUSPENDED', 'ARCHIVED'] } } }),
      this.prisma.schoolSubscription.count({ where: { status: 'ACTIVE', OR: [{ endsAt: null }, { endsAt: { gt: now } }] } }),
      this.prisma.schoolSubscription.count({ where: { status: 'PENDING_PAYMENT' } }),
      ...months.map((start, i) => this.prisma.school.count({ where: { createdAt: { gte: start, lt: months[i + 1] ?? new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)) } } })),
    ], { isolationLevel: 'RepeatableRead' });
    return { totalSchools, activeSchools, inactiveSchools, provisioning, failedProvisioning,
      subscriptions: { active, pending, other: totalSchools - active - pending },
      growth: months.map((month, i) => ({ key: month.toISOString().slice(0, 7), label: month.toLocaleString('en', { month: 'short', timeZone: 'UTC' }), value: growth[i] })),
    };
  }
}

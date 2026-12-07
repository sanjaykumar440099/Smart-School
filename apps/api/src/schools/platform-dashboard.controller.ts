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
    const [totalSchools, activeSchools, provisioning, failedProvisioning] = await Promise.all([
      this.prisma.school.count(),
      this.prisma.school.count({ where: { status: 'ACTIVE' } }),
      this.prisma.provisioningJob.count({ where: { status: { in: ['QUEUED', 'RUNNING'] } } }),
      this.prisma.provisioningJob.count({ where: { status: 'FAILED' } }),
    ]);
    return { totalSchools, activeSchools, provisioning, failedProvisioning };
  }
}

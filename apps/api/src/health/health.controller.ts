import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PlatformPrismaService) {}

  @Get('live')
  @ApiOperation({ summary: 'Check whether the API process is running' })
  live() {
    return { status: 'ok' };
  }

  @Get('ready')
  @ApiOperation({ summary: 'Check whether the API can reach its platform database' })
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ready', dependencies: { platformDatabase: 'ready' } };
    } catch {
      throw new ServiceUnavailableException({
        code: 'PLATFORM_DATABASE_UNAVAILABLE',
        message: 'The platform database is not ready',
      });
    }
  }
}

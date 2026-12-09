import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { TenantDatabaseModule } from '../database/tenant-database.module.js';
import { SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { SchoolAnalyticsController } from './analytics.controller.js';
import { SchoolAnalyticsInsightsService } from './analytics-insights.service.js';
import { SchoolAnalyticsService } from './analytics.service.js';
import { SchoolScheduledReportsService } from './scheduled-reports.service.js';

@Module({
  imports: [AuthModule, TenantDatabaseModule],
  controllers: [SchoolAnalyticsController],
  providers: [SchoolAnalyticsService, SchoolAnalyticsInsightsService, SchoolScheduledReportsService, SchoolPermissionsGuard],
})
export class SchoolAnalyticsModule {}

import { BadRequestException, Injectable } from '@nestjs/common';
import { AnalyticsPeriodValidationError, buildSchoolAnalyticsSummary, resolveAnalyticsPeriod, type AnalyticsDatePeriod } from '@smart-school/reporting/analytics';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { AnalyticsQueryDto } from './dto/analytics-query.dto.js';

@Injectable()
export class SchoolAnalyticsService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async summary(schoolId: string, query: AnalyticsQueryDto) {
    let period: AnalyticsDatePeriod;
    try {
      period = resolveAnalyticsPeriod(query);
    } catch (error) {
      if (error instanceof AnalyticsPeriodValidationError) {
        throw new BadRequestException({ code: error.code, message: error.message });
      }
      throw error;
    }

    return this.tenantDatabases.withSchoolClient(schoolId, (client) => buildSchoolAnalyticsSummary(client, period));
  }
}

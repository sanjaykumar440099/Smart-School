import { Controller, Get, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { AnalyticsQueryDto } from './dto/analytics-query.dto.js';
import { SchoolAnalyticsService } from './analytics.service.js';

@ApiTags('Analytics')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('analytics')
@RequirePermissions('school:analytics:read')
@Controller('school/analytics')
export class SchoolAnalyticsController {
  constructor(private readonly analytics: SchoolAnalyticsService) {}

  @Get()
  @ApiOperation({ summary: 'Get tenant-scoped school analytics for a date range' })
  summary(@Query() query: AnalyticsQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.analytics.summary(request.schoolUser.schoolId, query);
  }
}

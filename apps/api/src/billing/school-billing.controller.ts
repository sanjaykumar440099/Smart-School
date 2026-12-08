import { Controller, Get, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { BillingService } from './billing.service.js';

@ApiTags('School billing')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@Controller('school/billing')
export class SchoolBillingController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  @RequirePermissions('school:billing:read')
  @ApiOperation({ summary: 'View this school subscription terms and payment availability' })
  get(@Req() request: AuthenticatedSchoolRequest) {
    return this.billing.schoolBilling(request.schoolUser.schoolId);
  }
}

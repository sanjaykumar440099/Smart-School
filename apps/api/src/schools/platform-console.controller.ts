import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlatformRoles, PlatformAccessTokenGuard, type AuthenticatedPlatformRequest } from '../auth/platform-access-token.guard.js';
import { PlatformConsoleService } from './platform-console.service.js';
import { SchoolRegistrationService } from './school-registration.service.js';
import { OperatorRoleDto, SchoolAdministratorDto, PlanCatalogDto, SchoolInformationDto, AuditQuery, ConfirmTransferDto, SettlementStatementDto, CreateOperatorDto, DirectoryQuery, SchoolsDirectoryQuery, DomainDto, MerchantDto, OperatorAccessDto, TrialDefaultDto, SchoolAccessDto, SubscriptionTermDto } from './dto/console.dto.js';

@ApiTags('Super Admin workspace')
@ApiBearerAuth()
@UseGuards(PlatformAccessTokenGuard)
@Controller('platform/console')
export class PlatformConsoleController {
  constructor(private readonly console: PlatformConsoleService, private readonly schools: SchoolRegistrationService) {}

  @Get('schools')
  directory(@Query() q: SchoolsDirectoryQuery) { return this.console.directory(q); }

  @Get('schools/:id')
  school(@Param('id', ParseUUIDPipe) id: string) { return this.console.school(id); }

  @Patch('schools/:id/administrators/:userId')
  administrator(@Param('id', ParseUUIDPipe) id: string, @Param('userId', ParseUUIDPipe) userId: string, @Body() body: SchoolAdministratorDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.updateAdministrator(id, userId, req.platformUser.id, body);
  }

  @Patch('schools/:id/information')
  information(@Param('id', ParseUUIDPipe) id: string, @Body() body: SchoolInformationDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.updateInformation(id, req.platformUser.id, body);
  }

  @Patch('schools/:id/access')
  access(@Param('id', ParseUUIDPipe) id: string, @Body() body: SchoolAccessDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.setAccess(id, req.platformUser.id, body);
  }

  @Post('schools/:id/term')
  term(@Param('id', ParseUUIDPipe) id: string, @Body() body: SubscriptionTermDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.setTerm(id, req.platformUser.id, body);
  }

  @Patch('schools/:id/merchant')
  merchant(@Param('id', ParseUUIDPipe) id: string, @Body() body: MerchantDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.merchant(id, req.platformUser.id, body);
  }

  @Post('schools/:id/domains')
  domain(@Param('id', ParseUUIDPipe) id: string, @Body() body: DomainDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.addDomain(id, req.platformUser.id, body.hostname);
  }

  @Post('schools/:id/domains/:domainId/challenge')
  challenge(@Param('id', ParseUUIDPipe) id: string, @Param('domainId', ParseUUIDPipe) domainId: string, @Req() req: AuthenticatedPlatformRequest) {
    return this.schools.issueDomainChallenge(id, req.platformUser.id, domainId);
  }

  @Post('schools/:id/jobs/:jobId/retry')
  retry(@Param('id', ParseUUIDPipe) id: string, @Param('jobId', ParseUUIDPipe) jobId: string, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.retryJob(id, jobId, req.platformUser.id);
  }

  @Get('schools/:id/payments')
  payments(@Param('id', ParseUUIDPipe) id: string, @Query() q: DirectoryQuery) { return this.console.payments(id, q); }

  @Get('users')
  users(@Query() q: DirectoryQuery, @Req() req: AuthenticatedPlatformRequest) { return this.console.users(q, req.platformUser.id); }

  @Post('users')
  addUser(@Body() body: CreateOperatorDto, @Req() req: AuthenticatedPlatformRequest) { return this.console.createOperator(req.platformUser.id, body); }

  @Patch('users/:id/role')
  role(@Param('id', ParseUUIDPipe) id: string, @Body() body: OperatorRoleDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.operatorRole(id, req.platformUser.id, body.platformRole);
  }

  @Patch('users/:id')
  changeUser(@Param('id', ParseUUIDPipe) id: string, @Body() body: OperatorAccessDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.operatorAccess(id, req.platformUser.id, body.active);
  }

  @Get('audit')
  audit(@Query() q: AuditQuery) { return this.console.events(q); }

  @Get('health')
  health(@Query() q: DirectoryQuery) { return this.console.health(q); }

  @Get('settings')
  settings() { return this.console.settings(); }

  @Post('settings/plans')
  createPlan(@Body() body: PlanCatalogDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.saveCatalogPlan(null, req.platformUser.id, body);
  }

  @Patch('settings/plans/:id/catalog')
  updatePlan(@Param('id', ParseUUIDPipe) id: string, @Body() body: PlanCatalogDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.saveCatalogPlan(id, req.platformUser.id, body);
  }

  @Patch('settings/plans/:id')
  defaultTrial(@Param('id', ParseUUIDPipe) id: string, @Body() body: TrialDefaultDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.defaultTrial(id, req.platformUser.id, body);
  }

  @Post('schools/:id/settlements')
  statement(@Param('id', ParseUUIDPipe) id: string, @Body() body: SettlementStatementDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.recordStatement(id, req.platformUser.id, body);
  }

  @Patch('settlements/:id/transfer')
  transfer(@Param('id', ParseUUIDPipe) id: string, @Body() body: ConfirmTransferDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.console.confirmTransfer(id, req.platformUser.id, body);
  }

  @PlatformRoles('PLATFORM_BILLING')
  @Get('finance')
  finance(@Query() q: DirectoryQuery) { return this.console.revenue(q); }
}

import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { PlatformRoles, PlatformAccessTokenGuard, type AuthenticatedPlatformRequest } from '../auth/platform-access-token.guard.js';
import { CreateSubscriptionQuoteDto } from './dto/create-subscription-quote.dto.js';
import { BillingService } from './billing.service.js';

@ApiTags('Platform billing')
@ApiBearerAuth()
@PlatformRoles('PLATFORM_BILLING')
@UseGuards(PlatformAccessTokenGuard)
@Controller('platform/billing')
export class PlatformBillingController {
  constructor(private readonly billing: BillingService) {}

  @Get()
  @ApiOperation({ summary: 'Get proposed plan catalog, school quotes, and illustrative revenue scenarios' })
  overview() {
    return this.billing.overview();
  }

  @Post('schools/:schoolId/quote')
  @ApiOperation({ summary: 'Create a non-binding school subscription quote without collecting payment' })
  createQuote(
    @Param('schoolId', new ParseUUIDPipe()) schoolId: string,
    @Body() input: CreateSubscriptionQuoteDto,
    @Req() request: AuthenticatedPlatformRequest,
  ) {
    return this.billing.createQuote(schoolId, request.platformUser.id, input.planCode, input.billingInterval);
  }
}

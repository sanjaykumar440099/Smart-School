import { Body, Controller, Get, Headers, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SchoolAccessTokenGuard, type AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { RequireModule, RequirePermissions, SchoolPermissionsGuard } from '../auth/school-permissions.guard.js';
import { CreateFeeCategoryDto } from './dto/create-fee-category.dto.js';
import { CreateFeeAdjustmentDto } from './dto/create-fee-adjustment.dto.js';
import { CreateFeeStructureDto } from './dto/create-fee-structure.dto.js';
import { FeeInvoiceQueryDto } from './dto/fee-invoice-query.dto.js';
import { GenerateFeeInvoicesDto } from './dto/generate-fee-invoices.dto.js';
import { RecordFeePaymentDto } from './dto/record-fee-payment.dto.js';
import { RecordFeeRefundDto } from './dto/record-fee-refund.dto.js';
import { ReviewFeeRefundDto } from './dto/review-fee-refund.dto.js';
import { FeesService } from './fees.service.js';

@ApiTags('School fee management')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('fees')
@Controller('school/fees')
export class FeesController {
  constructor(private readonly fees: FeesService) {}

  @Get()
  @RequirePermissions('school:fees:read')
  @ApiOperation({ summary: 'Get fee setup, academic years, structures, and collection summary' })
  overview(@Query('academicYearId') academicYearId: string | undefined, @Req() request: AuthenticatedSchoolRequest) {
    return this.fees.overview(request.schoolUser.schoolId, academicYearId);
  }

  @Post('categories')
  @RequirePermissions('school:fees:manage')
  @ApiOperation({ summary: 'Create a fee category' })
  createCategory(@Body() input: CreateFeeCategoryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.fees.createCategory(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('structures')
  @RequirePermissions('school:fees:manage')
  @ApiOperation({ summary: 'Create an academic-year fee structure and its installments' })
  createStructure(@Body() input: CreateFeeStructureDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.fees.createStructure(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('structures/:structureId/deactivate')
  @RequirePermissions('school:fees:manage')
  @ApiOperation({ summary: 'Deactivate a fee schedule so it is excluded from future invoices' })
  deactivateStructure(@Param('structureId', new ParseUUIDPipe()) structureId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.fees.deactivateStructure(request.schoolUser.schoolId, request.schoolUser.id, structureId);
  }

  @Post('invoices/generate')
  @RequirePermissions('school:fees:manage')
  @ApiOperation({ summary: 'Generate an installment invoice for active students in one section' })
  generateInvoices(@Body() input: GenerateFeeInvoicesDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.fees.generateInvoices(request.schoolUser.schoolId, request.schoolUser.id, input);
  }

  @Post('invoices/:invoiceId/adjustments')
  @RequirePermissions('school:fees:manage')
  @ApiOperation({ summary: 'Add an audited charge or credit to an issued invoice' })
  adjustInvoice(
    @Param('invoiceId', new ParseUUIDPipe()) invoiceId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() input: CreateFeeAdjustmentDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.fees.adjustInvoice(request.schoolUser.schoolId, request.schoolUser.id, invoiceId, idempotencyKey, input);
  }

  @Get('invoices')
  @RequirePermissions('school:fees:read')
  @ApiOperation({ summary: 'Search and page through school fee invoices' })
  listInvoices(@Query() query: FeeInvoiceQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.fees.listInvoices(request.schoolUser.schoolId, query);
  }

  @Get('reports/pending')
  @RequirePermissions('school:fees:read')
  @ApiOperation({ summary: 'Get pending fee balances by student and invoice' })
  pendingReport(@Query() query: FeeInvoiceQueryDto, @Req() request: AuthenticatedSchoolRequest) {
    return this.fees.pendingReport(request.schoolUser.schoolId, query);
  }

  @Get('invoices/:invoiceId')
  @RequirePermissions('school:fees:read')
  @ApiOperation({ summary: 'Get an invoice with its payment and refund ledger' })
  invoiceDetail(@Param('invoiceId', new ParseUUIDPipe()) invoiceId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.fees.invoiceDetail(request.schoolUser.schoolId, invoiceId);
  }

  @Post('invoices/:invoiceId/payments')
  @RequirePermissions('school:fees:manage')
  @ApiOperation({ summary: 'Record a payment already received by the school; this does not create an online payment' })
  recordPayment(
    @Param('invoiceId', new ParseUUIDPipe()) invoiceId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() input: RecordFeePaymentDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.fees.recordPayment(request.schoolUser.schoolId, request.schoolUser.id, invoiceId, idempotencyKey, input);
  }

  @Post('payments/:paymentId/refund-requests')
  @RequirePermissions('school:fees:refund:request')
  @ApiOperation({ summary: 'Request ledger recording for a refund already issued by the school' })
  requestRefund(
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
    @Headers('idempotency-key') idempotencyKey: string,
    @Body() input: RecordFeeRefundDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.fees.requestRefund(request.schoolUser.schoolId, request.schoolUser.id, paymentId, idempotencyKey, input);
  }

  @Get('refund-requests')
  @RequirePermissions('school:fees:refund:approve')
  @ApiOperation({ summary: 'List pending fee refund requests for independent review' })
  listRefundRequests(@Req() request: AuthenticatedSchoolRequest) {
    return this.fees.listRefundRequests(request.schoolUser.schoolId);
  }

  @Post('refund-requests/:requestId/approve')
  @RequirePermissions('school:fees:refund:approve')
  @ApiOperation({ summary: 'Approve another member\'s refund request and update the school fee ledger' })
  approveRefundRequest(
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() input: ReviewFeeRefundDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.fees.reviewRefundRequest(request.schoolUser.schoolId, request.schoolUser.id, requestId, 'APPROVED', input.reason);
  }

  @Post('refund-requests/:requestId/reject')
  @RequirePermissions('school:fees:refund:approve')
  @ApiOperation({ summary: 'Reject another member\'s refund request' })
  rejectRefundRequest(
    @Param('requestId', new ParseUUIDPipe()) requestId: string,
    @Body() input: ReviewFeeRefundDto,
    @Req() request: AuthenticatedSchoolRequest,
  ) {
    return this.fees.reviewRefundRequest(request.schoolUser.schoolId, request.schoolUser.id, requestId, 'REJECTED', input.reason);
  }

  @Get('payments/:paymentId/receipt')
  @RequirePermissions('school:fees:read')
  @ApiOperation({ summary: 'Get receipt details for a recorded school payment' })
  receipt(@Param('paymentId', new ParseUUIDPipe()) paymentId: string, @Req() request: AuthenticatedSchoolRequest) {
    return this.fees.receipt(request.schoolUser.schoolId, paymentId);
  }
}

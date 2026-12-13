import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@smart-school/database-clients/platform';
import {
  PlatformAccessTokenGuard,
  PlatformRoles,
  type AuthenticatedPlatformRequest,
} from '../auth/platform-access-token.guard.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { DirectoryQuery } from './dto/console.dto.js';
import { IssueSubscriptionInvoice, RecordSubscriptionReceipt } from './dto/subscription-invoice.dto.js';

const day = () => new Date().toISOString().slice(0, 10);
const openStatuses = ['ISSUED', 'OPEN', 'UNPAID', 'PENDING', 'OVERDUE', 'PARTIALLY_PAID'];
function reportDuplicate(error: unknown, message: string): never {
  if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002')
    throw new ConflictException(message);
  throw error;
}

@ApiTags('Subscription invoices and receipts')
@ApiBearerAuth()
@PlatformRoles('PLATFORM_BILLING')
@UseGuards(PlatformAccessTokenGuard)
@Controller('platform/console/subscription-invoices')
export class SubscriptionInvoicesController {
  constructor(private readonly db: PlatformPrismaService) {}

  @Get()
  @ApiOperation({ summary: 'List INR subscription invoices, matched receipts and balances' })
  async list(@Query() q: DirectoryQuery) {
    const search = { contains: q.search.trim(), mode: 'insensitive' as const };
    const where = {
      currency: 'INR',
      OR: [{ invoiceNumber: search }, { subscription: { school: { name: search } } }],
    };
    const [items, total, subscriptions] = await this.db.$transaction(
      [
        this.db.subscriptionInvoice.findMany({
          where,
          orderBy: [{ issuedAt: 'desc' }, { id: 'desc' }],
          skip: (q.page - 1) * 25,
          take: 25,
          include: {
            subscription: { select: { school: { select: { name: true } } } },
            receipts: {
              select: { id: true, amount: true, receivedAt: true, reference: true },
              orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
            },
          },
        }),
        this.db.subscriptionInvoice.count({ where }),
        this.db.schoolSubscription.findMany({
          where: { school: { status: 'ACTIVE' } },
          select: { id: true, quotedPrice: true, school: { select: { name: true } } },
          orderBy: { school: { name: 'asc' } },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    return {
      total,
      subscriptions,
      items: items.map((i) => {
        const received = i.receipts.reduce((sum, r) => sum.plus(r.amount), new Prisma.Decimal(0));
        const balance = i.status === 'PAID' ? new Prisma.Decimal(0) : i.amount.minus(received);
        return {
          id: i.id,
          invoiceNumber: i.invoiceNumber,
          school: i.subscription.school.name,
          amount: i.amount,
          issuedAt: i.issuedAt,
          dueAt: i.dueAt,
          status: i.status,
          received,
          balance,
          canRecord: openStatuses.includes(i.status) && balance.gt(0),
          receipts: i.receipts,
        };
      }),
    };
  }

  @Post()
  @ApiOperation({ summary: 'Issue an INR invoice against an existing school subscription' })
  async issue(@Body() b: IssueSubscriptionInvoice, @Req() req: AuthenticatedPlatformRequest) {
    if (b.dueDate < day()) throw new BadRequestException('Due date must be today or later (UTC).');
    try {
      return await this.db.$transaction(async (tx) => {
        const sub = await tx.schoolSubscription.findFirst({
          where: { id: b.subscriptionId, school: { status: 'ACTIVE' } },
          select: { schoolId: true },
        });
        if (!sub) throw new NotFoundException('Active school subscription account not found.');
        const invoice = await tx.subscriptionInvoice.create({
          data: {
            subscriptionId: b.subscriptionId,
            invoiceNumber: b.invoiceNumber,
            amount: b.amount,
            currency: 'INR',
            status: 'ISSUED',
            issuedAt: new Date(),
            dueAt: new Date(b.dueDate),
          },
        });
        await tx.platformAuditLog.create({
          data: {
            schoolId: sub.schoolId,
            actorUserId: req.platformUser.id,
            action: 'subscription.invoice.issue',
            entityType: 'SubscriptionInvoice',
            entityId: invoice.id,
          },
        });
        return { id: invoice.id, invoiceNumber: invoice.invoiceNumber };
      });
    } catch (e) {
      reportDuplicate(e, 'This invoice number is already in use.');
    }
  }

  @Post(':id/receipts')
  @ApiOperation({ summary: 'Match a verified incoming transfer to an invoice' })
  async receive(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() b: RecordSubscriptionReceipt,
    @Req() req: AuthenticatedPlatformRequest,
  ) {
    if (b.receivedDate > day()) throw new BadRequestException('Receipt date cannot be in the future.');
    try {
      return await this.db.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT id FROM "SubscriptionInvoice" WHERE id=${id}::uuid FOR UPDATE`;
        const i = await tx.subscriptionInvoice.findUnique({
          where: { id },
          include: { subscription: { select: { schoolId: true } } },
        });
        if (!i) throw new NotFoundException('Invoice not found.');
        if (!openStatuses.includes(i.status) || i.currency !== 'INR')
          throw new ConflictException('This invoice is not open for INR receipts.');
        if (b.receivedDate < i.issuedAt.toISOString().slice(0, 10))
          throw new BadRequestException('Receipt date must be on or after issue.');
        const amounts = await tx.subscriptionReceipt.aggregate({
          where: { invoiceId: id },
          _sum: { amount: true },
          _max: { receivedAt: true },
        });
        const balance = i.amount.minus(amounts._sum.amount ?? 0).minus(b.amount);
        if (balance.lt(0)) throw new ConflictException('Receipt exceeds the outstanding balance.');
        const receivedAt = new Date(b.receivedDate);
        const receipt = await tx.subscriptionReceipt.create({
          data: { invoiceId: id, amount: b.amount, reference: b.reference, receivedAt },
        });
        const status = balance.isZero() ? 'PAID' : 'PARTIALLY_PAID';
        const paidAt = balance.isZero()
          ? new Date(Math.max(+receivedAt, amounts._max.receivedAt?.getTime() ?? 0))
          : null;
        await tx.subscriptionInvoice.update({ where: { id }, data: { status, paidAt } });
        await tx.platformAuditLog.create({
          data: {
            schoolId: i.subscription.schoolId,
            actorUserId: req.platformUser.id,
            action: 'subscription.receipt.record',
            entityType: 'SubscriptionReceipt',
            entityId: receipt.id,
            metadata: { invoiceId: id },
          },
        });
        return { id: receipt.id, status, balance };
      });
    } catch (e) {
      reportDuplicate(e, 'This bank transfer reference has already been recorded.');
    }
  }
}

import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  Headers,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiProperty, ApiTags } from '@nestjs/swagger';
import { IsDateString, IsEmail, IsString, IsIn, IsUUID, IsOptional, Matches, MaxLength } from 'class-validator';
import { createHash, randomBytes } from 'node:crypto';
import {
  PlatformAccessTokenGuard,
  PlatformRoles,
  type AuthenticatedPlatformRequest,
} from '../auth/platform-access-token.guard.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { DirectoryQuery } from './dto/console.dto.js';

class TicketDto {
  @ApiProperty({ maxLength: 160 })
  @IsString() @Matches(/\S/) @MaxLength(160) subject!: string;
  @ApiProperty({ maxLength: 2000 })
  @IsString() @Matches(/\S/) @MaxLength(2000) description!: string;
}
class UpdateTicketDto {
  @IsDateString() version!: string;
  @IsIn(['LOW', 'NORMAL', 'HIGH', 'URGENT']) priority!: string;
  @IsOptional() @IsUUID() assigneeId?: string;
  @IsOptional() @IsString() @MaxLength(2000) reply?: string;
  @IsIn(['OPEN', 'CLOSED']) status!: string;
}
class NotificationDto {
  @IsUUID() schoolId!: string;
  @IsString() @Matches(/\S/) @MaxLength(160) title!: string;
  @IsString() @Matches(/\S/) @MaxLength(500) body!: string;
}
class TermDto {
  @ApiProperty({ format: 'email' })
  @IsEmail() @MaxLength(320) email!: string;
  @ApiProperty({ format: 'date' })
  @IsDateString({ strict: true }) @Matches(/^\d{4}-\d{2}-\d{2}$/) endDate!: string;
}
class FixDto {
  @ApiProperty({ format: 'date-time' })
  @IsDateString({ strict: true }) observedAt!: string;
}
const digest = (s: string) => createHash('sha256').update(s).digest('hex');

@ApiTags('Platform operations')
@ApiBearerAuth()
@Controller('platform/operations')
@UseGuards(PlatformAccessTokenGuard)
export class PlatformOperationsController {
  constructor(
    private readonly db: PlatformPrismaService,
    private readonly tenants: TenantDatabaseClientManager,
  ) {}
  @PlatformRoles('PLATFORM_SUPPORT')
  @Get('tickets') async tickets(@Query() q: DirectoryQuery) {
    const [items, total] = await this.db.$transaction([
      this.db.platformSupportTicket.findMany({
        skip: (q.page - 1) * 25,
        take: 25,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      }),
      this.db.platformSupportTicket.count(),
    ]);
    return { items, total };
  }
  @PlatformRoles('PLATFORM_SUPPORT')
  @Post('tickets') ticket(@Body() body: TicketDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.db.$transaction(async (tx) => {
      const t = await tx.platformSupportTicket.create({
        data: { subject: body.subject.trim(), description: body.description.trim() },
      });
      await tx.platformAuditLog.create({
        data: {
          action: 'support.ticket.open',
          entityId: t.id,
          entityType: 'SupportTicket',
          actorUserId: req.platformUser.id,
        },
      });
      return t;
    });
  }
  @PlatformRoles('PLATFORM_SUPPORT')
  @Patch('tickets/:id/close') close(
    @Param('id', ParseUUIDPipe) id: string,
    @Req() req: AuthenticatedPlatformRequest,
  ) {
    return this.db.$transaction(async (tx) => {
      const result = await tx.platformSupportTicket.updateMany({
        where: { id, closedAt: null },
        data: { closedAt: new Date() },
      });
      if (!result.count) throw new ConflictException('This ticket is already closed or unavailable.');
      await tx.platformAuditLog.create({
        data: {
          action: 'support.ticket.close',
          entityId: id,
          entityType: 'SupportTicket',
          actorUserId: req.platformUser.id,
        },
      });
      return { id };
    });
  }
  @PlatformRoles('PLATFORM_SUPPORT')
  @Patch('tickets/:id') async updateTicket(@Param('id', ParseUUIDPipe) id: string, @Body() body: UpdateTicketDto, @Req() req: AuthenticatedPlatformRequest) {
    return this.db.$transaction(async tx => {
      const ticket = await tx.platformSupportTicket.findUnique({ where: { id } });
      if (!ticket) throw new NotFoundException('Ticket not found.');
      if (body.assigneeId && !await tx.platformUser.count({ where: { id: body.assigneeId, isActive: true, platformRole: { not: null } } })) throw new BadRequestException('Choose an active platform operator.');
      const replies = Array.isArray(ticket.replies) ? ticket.replies : [];
      if (body.reply?.trim()) replies.push({ body: body.reply.trim(), actorId: req.platformUser.id, actorEmail: req.platformUser.email, at: new Date().toISOString() });
      const changed = await tx.platformSupportTicket.updateMany({ where: { id, updatedAt: new Date(body.version) }, data: { priority: body.priority, assigneeId: body.assigneeId ?? null, replies, closedAt: body.status === 'CLOSED' ? ticket.closedAt ?? new Date() : null } });
      if (!changed.count) throw new ConflictException('Ticket changed. Reload before saving.');
      await tx.platformAuditLog.create({ data: { actorUserId: req.platformUser.id, action: 'support.ticket.update', entityType: 'SupportTicket', entityId: id } });
      return { id };
    });
  }
  @PlatformRoles('PLATFORM_SUPPORT')
  @Get('operators') async operators() {
    return this.db.platformUser.findMany({ where: { isActive: true, platformRole: { not: null } }, select: { id: true, firstName: true, lastName: true }, orderBy: { firstName: 'asc' }, take: 200 });
  }
  @PlatformRoles('PLATFORM_SUPPORT')
  @Get('recipient-schools') async recipientSchools() {
    return this.db.school.findMany({ where: { status: 'ACTIVE' }, select: { id: true, name: true }, orderBy: { name: 'asc' }, take: 1000 });
  }
  @PlatformRoles('PLATFORM_SUPPORT')
  @Get('notifications') async deliveries(@Query() q: DirectoryQuery) {
    const [items, total] = await this.db.$transaction([
      this.db.platformNotificationDelivery.findMany({ skip: (q.page - 1) * 25, take: 25, orderBy: [{ createdAt: 'desc' }, { id: 'asc' }] }),
      this.db.platformNotificationDelivery.count(),
    ]);
    return { items: items.map(item => ({ ...item, canRetry: item.status === 'FAILED' || (item.status === 'PENDING' && item.lastAttemptAt.getTime() < Date.now() - 300000) })), total };
  }
  @PlatformRoles('PLATFORM_SUPPORT')
  @Post('notifications') async notify(@Body() body: NotificationDto, @Req() req: AuthenticatedPlatformRequest) {
    const members = await this.db.schoolMembership.findMany({ where: { schoolId: body.schoolId, status: 'ACTIVE', role: { code: 'SCHOOL_ADMIN' }, platformUser: { isActive: true }, school: { status: 'ACTIVE' } }, select: { platformUserId: true } });
    if (!members.length) throw new BadRequestException('No active school administrator can receive this notification.');
    const delivery = await this.db.$transaction(async tx => {
      const delivery = await tx.platformNotificationDelivery.create({ data: { schoolId: body.schoolId, title: body.title.trim(), body: body.body.trim(), createdBy: req.platformUser.id } });
      await tx.platformAuditLog.create({ data: { actorUserId: req.platformUser.id, schoolId: body.schoolId, action: 'notification.send', entityType: 'NotificationDelivery', entityId: delivery.id } });
      return delivery;
    });
    return this.deliverNotification(delivery.id);
  }
  @PlatformRoles('PLATFORM_SUPPORT')
  @Post('notifications/:id/retry') async retryNotification(@Param('id', ParseUUIDPipe) id: string, @Req() req: AuthenticatedPlatformRequest) {
    const changed = await this.db.platformNotificationDelivery.updateMany({ where: { id, OR: [{ status: 'FAILED' }, { status: 'PENDING', lastAttemptAt: { lt: new Date(Date.now() - 300000) } }] }, data: { status: 'PENDING', errorCode: null, lastAttemptAt: new Date() } });
    if (!changed.count) throw new ConflictException('Only failed or interrupted deliveries older than five minutes can be retried.');
    await this.db.platformAuditLog.create({ data: { actorUserId: req.platformUser.id, action: 'notification.retry', entityType: 'NotificationDelivery', entityId: id } });
    return this.deliverNotification(id);
  }
  private async deliverNotification(id: string) {
    const delivery = await this.db.platformNotificationDelivery.findUniqueOrThrow({ where: { id } });
    try {
      const members = await this.db.schoolMembership.findMany({ where: { schoolId: delivery.schoolId, status: 'ACTIVE', role: { code: 'SCHOOL_ADMIN' }, platformUser: { isActive: true }, school: { status: 'ACTIVE' } }, select: { platformUserId: true } });
      if (!members.length) throw new Error('No recipients');
      await this.tenants.withSchoolClient(delivery.schoolId, db => db.schoolNotification.createMany({ data: members.map(m => ({ userId: m.platformUserId, dedupeKey: 'platform:' + id, kind: 'PLATFORM', title: delivery.title, body: delivery.body, target: '/school/communications' })), skipDuplicates: true }));
      return await this.db.platformNotificationDelivery.update({ where: { id }, data: { status: 'DELIVERED', recipientCount: members.length, deliveredAt: new Date(), errorCode: null } });
    } catch {
      return this.db.platformNotificationDelivery.update({ where: { id }, data: { status: 'FAILED', errorCode: 'SCHOOL_INBOX_UNAVAILABLE' } });
    }
  }

  @Post('schools/:id/parent-term') parentTerm(
    @Param('id', ParseUUIDPipe) schoolId: string,
    @Body() body: TermDto,
    @Req() req: AuthenticatedPlatformRequest,
  ) {
    const endsAt = new Date(new Date(body.endDate).getTime() + 86400000);
    if (endsAt <= new Date()) throw new BadRequestException('Choose a current or future last day.');
    return this.db.$transaction(async (tx) => {
      const m = await tx.schoolMembership.findFirst({
        where: {
          schoolId,
          status: 'ACTIVE',
          school: { status: 'ACTIVE' },
          role: { code: 'PARENT' },
          platformUser: { email: body.email.trim().toLowerCase(), isActive: true },
        },
        select: { id: true },
      });
      if (!m)
        throw new NotFoundException(
          'An active parent membership with this email is required at this school.',
        );
      // Older submissions must never shorten an already approved term.
      await tx.$queryRaw`SELECT id FROM "SchoolMembership" WHERE id=${m.id}::uuid FOR UPDATE`;
      const current = await tx.parentSubscriptionTerm.findUnique({ where: { membershipId: m.id } });
      if (current && current.endsAt >= endsAt)
        throw new ConflictException('The term already covers that date.');
      await tx.parentSubscriptionTerm.upsert({
        where: { membershipId: m.id },
        create: { membershipId: m.id, endsAt },
        update: { endsAt },
      });
      await tx.platformAuditLog.create({
        data: {
          schoolId,
          actorUserId: req.platformUser.id,
          action: 'parent.subscription.extend',
          entityType: 'SchoolMembership',
          entityId: m.id,
        },
      });
      return { endsAt };
    });
  }
  @Get('schools/:id/buses') async buses(@Param('id', ParseUUIDPipe) schoolId: string) {
    const [buses, devices] = await Promise.all([
      this.tenants.withSchoolClient(schoolId, (t) =>
        t.transportVehicle.findMany({
          where: { status: 'ACTIVE', vehicleType: 'BUS' },
          select: { id: true, registrationNumber: true },
          orderBy: { registrationNumber: 'asc' },
        }),
      ),
      this.db.busGpsDevice.findMany({ where: { schoolId }, select: { vehicleId: true, lastFixAt: true } }),
    ]);
    return buses.map((b) => ({
      ...b,
      paired: devices.some((d) => d.vehicleId === b.id),
      lastFixAt: devices.find((d) => d.vehicleId === b.id)?.lastFixAt ?? null,
    }));
  }
  @Post('schools/:id/buses/:vehicleId/pair') async pair(
    @Param('id', ParseUUIDPipe) schoolId: string,
    @Param('vehicleId', ParseUUIDPipe) vehicleId: string,
    @Req() req: AuthenticatedPlatformRequest,
  ) {
    const bus = await this.tenants.withSchoolClient(schoolId, (t) =>
      t.transportVehicle.count({ where: { id: vehicleId, status: 'ACTIVE', vehicleType: 'BUS' } }),
    );
    if (!bus) throw new NotFoundException('Active bus not found.');
    const token = randomBytes(32).toString('base64url');
    return this.db.$transaction(async (tx) => {
      await tx.busGpsDevice.upsert({
        where: { schoolId_vehicleId: { schoolId, vehicleId } },
        create: { schoolId, vehicleId, tokenHash: digest(token) },
        update: { tokenHash: digest(token), lastFixAt: null },
      });
      await tx.platformAuditLog.create({
        data: {
          schoolId,
          actorUserId: req.platformUser.id,
          action: 'transport.device.pair',
          entityType: 'TransportVehicle',
          entityId: vehicleId,
        },
      });
      return { token };
    });
  }
}
@ApiTags('GPS devices')
@ApiBearerAuth('device')
@Controller('transport/device')
export class DeviceFixController {
  constructor(private readonly db: PlatformPrismaService) {}
  @Post('fix') async fix(@Headers('authorization') auth: string | undefined, @Body() data: FixDto) {
    if (!auth || !/^Bearer [A-Za-z0-9_-]{43}$/.test(auth)) throw new UnauthorizedException();
    const tokenHash = digest(auth.slice(7));
    const at = new Date(data.observedAt);
    const age = Date.now() - at.getTime();
    if (age < 0 || age > 15 * 60_000)
      throw new BadRequestException('Send a GPS fix observed within the last 15 minutes.');
    const device = await this.db.busGpsDevice.findFirst({
      where: { tokenHash, school: { status: 'ACTIVE' } },
      select: { id: true },
    });
    if (!device) throw new UnauthorizedException();
    await this.db.busGpsDevice.updateMany({
      where: { id: device.id, tokenHash, OR: [{ lastFixAt: null }, { lastFixAt: { lt: at } }] },
      data: { lastFixAt: at },
    });
    return { received: true };
  }
}

import { AssetStorageService } from '../assets/asset-storage.service.js';
import { feePdf } from './fee-pdf.js';
import QRCode from 'qrcode';
import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
  Query,
  Param,
  ParseUUIDPipe,
  ForbiddenException,
  ServiceUnavailableException,
  Headers,
  type RawBodyRequest,
  StreamableFile,
  Logger,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  SchoolAccessTokenGuard,
  type AuthenticatedSchoolRequest as Request,
} from '../auth/school-access-token.guard.js';
import {
  RequireModule,
  RequirePermissions,
  SchoolPermissionsGuard,
} from '../auth/school-permissions.guard.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { calendar, currentDate, due, decimal, requireFee } from './fee-math.js';
import {
  audit,
  lock,
  lines,
  invoices,
  discount,
  notify,
  payment,
  plan,
  type Tx,
} from './ledger.js';
import { Discount, Tender, Plan, Reminder, Preferences } from './ledger.dto.js';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Request as ExpressRequest } from 'express';
import { checkModule } from '../navigation/access.js';

const staff = 'school:fees:manage';
type User = Request['schoolUser'];
const family = (user: User) => user.role === 'PARENT';
async function authorized(tx: Tx, u: User, studentId?: string) {
  if (!family(u)) {
    if (!u.permissions.includes('school:fees:read'))
      throw new ForbiddenException();
    return;
  }
  if (
    studentId &&
    !(await tx.studentGuardian.count({
      where: {
        studentId,
        guardian: { portalAccounts: { some: { platformUserId: u.id } } },
      },
    }))
  )
    throw new ForbiddenException();
}
async function identity(db: PlatformPrismaService, u: User) {
  const s = await db.school.findUniqueOrThrow({
    where: { id: u.schoolId },
    select: {
      name: true,
      slug: true,
      onboardingProfile: true,
      branding: { select: { logoObjectKey: true } },
    },
  });
  const info = s.onboardingProfile;
  const field = (k: string) =>
    info &&
    typeof info === 'object' &&
    !Array.isArray(info) &&
    typeof info[k] === 'string'
      ? info[k]
      : '';
  const file = s.branding?.logoObjectKey?.split('/').at(-1);
  return {
    name: s.name,
    slug: s.slug,
    address: field('address'),
    phone: field('contactPhone') || field('mobile') || field('phone'),
    logo: file ? '/api/v1/public/assets/' + u.schoolId + '/' + file : '',
  };
}
export async function reminders(
  tx: Tx,
  academicYearId: string,
  ids?: string[],
) {
  const cfg = await tx.feeSettings.findUnique({ where: { id: 1 } });
  if (!ids && !cfg?.enabled) return 0;
  const day = currentDate();
  const bills = await tx.feeInvoice.findMany({
    where: {
      academicYearId,
      studentId: ids ? { in: ids } : undefined,
      status: { in: ['ISSUED', 'PARTIALLY_PAID'] },
    },
    include: invoices,
  });
  const buckets = new Map<
    string,
    { id: string; period: string; a: number; t: number; due: string }
  >();
  for (const i of bills) {
    const offset = (Date.parse(day) - i.dueDate.getTime()) / 86400000;
    if (
      ids
        ? offset < 0
        : ![0, -(cfg?.before ?? 3), cfg?.after ?? 5].includes(offset)
    )
      continue;
    for (const l of lines(i)) {
      const k = i.studentId + l.period,
        entry = buckets.get(k) ?? {
          id: i.studentId,
          period: l.period,
          a: 0,
          t: 0,
          due: l.dueDate,
        };
      if (l.scope === 'ACADEMIC') entry.a += due(l);
      else entry.t += due(l);
      buckets.set(k, entry);
    }
  }
  let sent = 0;
  for (const { a, t, id, period, due: date } of buckets.values())
    if (a + t > 0)
      sent += await notify(
        tx,
        id,
        day + period,
        period +
          ' · Academic ₹' +
          decimal(a) +
          (t ? ' · Transport ₹' + decimal(t) : '') +
          ' · Due ' +
          date,
        period +
          ' · शैक्षिक शुल्क ₹' +
          decimal(a) +
          (t ? ' · परिवहन ₹' + decimal(t) : '') +
          ' · अंतिम तिथि ' +
          date,
      );
  return { sent };
}

@ApiTags('Monthly fees')
@ApiBearerAuth()
@UseGuards(SchoolAccessTokenGuard, SchoolPermissionsGuard)
@RequireModule('fees')
@Controller('school/fees/ledger')
export class LedgerController {
  constructor(
    private db: TenantDatabaseClientManager,
    private platform: PlatformPrismaService,
    private assets: AssetStorageService,
  ) {}
  run<T>(r: Request, fn: (tx: Tx, u: User) => Promise<T>, write = true) {
    const u = r.schoolUser;
    return this.db.withSchoolClient(u.schoolId, (c) =>
      c.$transaction(
        async (tx) => {
          if (write) await lock(tx);
          return fn(tx, u);
        },
        { timeout: 90000 },
      ),
    );
  }
  @Get()
  async overview(@Req() r: Request, @Query('year') year?: string) {
    const school = await identity(this.platform, r.schoolUser);
    return this.run(
      r,
      async (tx, u) => {
        await authorized(tx, u);
        const years = await tx.academicYear.findMany({
          orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }],
        });
        const day = new Date(currentDate());
        const y = year
          ? years.find((x) => x.id === year)
          : (years.find((x) => x.isCurrent) ??
            years.find((x) => x.startDate <= day && x.endDate >= day) ??
            years[0]);
        requireFee(y, 'Choose academic year');
        const academicYearId = y.id;
        const people = await tx.studentEnrollment.findMany({
          where: {
            academicYearId,
            student: family(u)
              ? {
                  guardians: {
                    some: {
                      guardian: {
                        portalAccounts: { some: { platformUserId: u.id } },
                      },
                    },
                  },
                }
              : undefined,
          },
          include: {
            section: { include: { schoolClass: true } },
            student: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                admissionNumber: true,
                guardians: {
                  where: family(u)
                    ? {
                        guardian: {
                          portalAccounts: { some: { platformUserId: u.id } },
                        },
                      }
                    : { isPrimary: true },
                  select: {
                    guardian: {
                      select: { firstName: true, lastName: true, phone: true },
                    },
                  },
                },
              },
            },
          },
          orderBy: { student: { firstName: 'asc' } },
        });
        const studentId = { in: people.map((p) => p.studentId) };
        const bills = await tx.feeInvoice.findMany({
          where: { studentId, academicYearId, status: { not: 'CANCELLED' } },
          include: {
            ...invoices,
            payments: {
              select: {
                receiptNumber: true,
                collectionId: true,
                amount: true,
                method: true,
                receivedAt: true,
                refundedAmount: true,
              },
            },
          },
          orderBy: { dueDate: 'asc' },
        });
        const receipts = await tx.feeCollection.findMany({
          where: { yearId: y.id, studentId },
          select: {
            id: true,
            studentId: true,
            method: true,
            amount: true,
            available: true,
            number: true,
            receivedAt: true,
            reference: true,
            snapshot: !family(u),
          },
          orderBy: { createdAt: 'desc' },
        });
        const orders = await tx.feeOrder.findMany({
          where: { yearId: y.id, studentId },
          select: {
            id: true,
            status: true,
            studentId: true,
            amount: true,
            url: true,
            createdAt: true,
          },
          orderBy: { createdAt: 'desc' },
        });
        return {
          school,
          years,
          year: y.id,
          months: calendar(y),
          today: currentDate(),
          gateway: !!credentials(u.schoolId),
          orders,
          receipts,
          settings: family(u)
            ? null
            : await tx.feeSettings.findUnique({ where: { id: 1 } }),
          classes: family(u)
            ? []
            : await tx.schoolClass.findMany({ include: { sections: true } }),
          plans: family(u)
            ? []
            : await tx.feePlan.findMany({
                where: { yearId: y.id },
                orderBy: { createdAt: 'desc' },
              }),
          discounts: family(u)
            ? []
            : await tx.feeConcession.findMany({
                where: { yearId: y.id },
                orderBy: { createdAt: 'desc' },
              }),
          students: people.map((p) => ({
            id: p.studentId,
            name: p.student.firstName + ' ' + p.student.lastName,
            admission: p.student.admissionNumber,
            roll: p.rollNumber,
            section: p.section.name,
            sectionId: p.sectionId,
            classId: p.section.schoolClassId,
            grade: p.section.schoolClass.name,
            parent: p.student.guardians[0]?.guardian,
            rows: bills
              .filter((i) => i.studentId === p.studentId)
              .flatMap((i) =>
                lines(i).map((l) => ({ ...l, payments: i.payments })),
              ),
          })),
        };
      },
      false,
    );
  }
  @Post('setup/:step')
  @RequirePermissions(staff)
  setup(@Req() r: Request, @Body() b: Plan, @Param('step') step: string) {
    return this.run(r, (tx, u) => plan(tx, b, u.id, step !== 'save'));
  }
  @Post('discount/:step')
  @RequirePermissions(staff)
  concession(
    @Req() r: Request,
    @Body() b: Discount,
    @Param('step') step: string,
  ) {
    if (
      r.schoolUser.role === 'ACCOUNTANT' &&
      !r.schoolUser.permissions.includes('school:fees:discount')
    )
      throw new ForbiddenException();
    return this.run(r, (tx, u) => discount(tx, b, u.id, step !== 'save'));
  }
  @Post('collect/:step')
  @RequirePermissions(staff)
  async collect(
    @Req() r: Request,
    @Body() b: Tender,
    @Param('step') step: string,
  ) {
    requireFee(
      step === 'preview' ||
        ['CASH', 'BANK_TRANSFER', 'CHEQUE'].includes(b.method),
      'Verify online payment first',
    );
    const school = {
      ...(await identity(this.platform, r.schoolUser)),
      cashier: r.schoolUser.email,
    };
    return this.run(r, (tx, u) =>
      payment(tx, b, u.id, school, step !== 'save'),
    );
  }
  @Post('reminders')
  @RequirePermissions(staff)
  remind(@Req() r: Request, @Body() b: Reminder) {
    return this.run(r, (tx) => reminders(tx, b.year, b.students));
  }
  @Post('settings')
  @RequirePermissions(staff)
  prefs(@Req() r: Request, @Body() b: Preferences) {
    return this.run(r, async (tx, u) => {
      await audit(tx, u.id, 'reminders', u.id, b);
      return tx.feeSettings.upsert({ where: { id: 1 }, update: b, create: b });
    });
  }

  @Get('receipts/:id')
  async receipt(
    @Req() r: Request,
    @Param('id', ParseUUIDPipe) id: string,
    @Query('lang') lang: string,
    @Query('size') size: string,
  ) {
    const receipt = await this.run(
      r,
      async (tx, u) => {
        const record = await tx.feeCollection.findUniqueOrThrow({
          where: { id },
        });
        await authorized(tx, u, record.studentId);
        requireFee(record.amount > 0, 'No receipt for balance adjustments');
        return record;
      },
      false,
    );
    const profile = await this.platform.schoolBranding.findUnique({
      where: { schoolId: r.schoolUser.schoolId },
    });
    const logo = profile?.logoObjectKey?.startsWith(
      'schools/' + r.schoolUser.schoolId + '/',
    )
      ? await this.assets
          .get(profile.logoObjectKey)
          .then((x) => x.body.toString('base64'))
          .catch(() => '')
      : '';
    return new StreamableFile(
      await feePdf(receipt, lang === 'hi', size === 'A5', logo),
      {
        type: 'application/pdf',
        disposition: 'inline; filename="receipt-' + receipt.number + '.pdf"',
      },
    );
  }
  private timer?: ReturnType<typeof setInterval>;
  onModuleInit() {
    this.timer = setInterval(
      () =>
        void this.scheduled().catch(() =>
          this.logger.warn('Fee scheduler unavailable'),
        ),
      3600000,
    );
    this.timer.unref();
  }
  private logger = new Logger('Fees');
  onModuleDestroy() {
    clearInterval(this.timer);
  }
  private async scheduled() {
    const schools = await this.platform.school.findMany({
      where: { status: 'ACTIVE' },
      select: { id: true },
    });
    for (const s of schools) {
      try {
        await checkModule(this.platform, s.id, 'fees');
        const links = await this.db.withSchoolClient(s.id, async (c) => {
          const settings = await c.feeSettings.findUnique({ where: { id: 1 } });
          if (settings?.enabled)
            for (const y of await c.academicYear.findMany({
              where: {
                OR: [
                  { isCurrent: true },
                  {
                    startDate: { lte: new Date() },
                    endDate: { gte: new Date() },
                  },
                ],
              },
            }))
              await c.$transaction(
                async (tx) => {
                  await lock(tx);
                  await reminders(tx, y.id);
                },
                { timeout: 60000 },
              );
          return c.feeOrder.findMany({
            where: { status: 'PENDING', providerId: { not: null } },
            take: 100,
          });
        });
        for (const link of links)
          if (link.providerId)
            await reconcile(this.db, this.platform, s.id, link.providerId);
      } catch {
        this.logger.warn('Skipped unavailable or disabled tenant ' + s.id);
      }
    }
  }
  @Post('orders')
  async order(@Req() r: Request, @Body() b: Tender) {
    const schoolId = r.schoolUser.schoolId;
    requireFee(['ONLINE', 'UPI'].includes(b.method), 'Choose online payment');
    const auth = credentials(schoolId);
    if (!auth)
      throw new ServiceUnavailableException(
        'Configure a test merchant account',
      );
    const order = await this.run(r, async (tx, u) => {
      await authorized(tx, u, b.student);
      if (!family(u) && !u.permissions.includes(staff))
        throw new ForbiddenException();
      requireFee(
        !!(await tx.studentEnrollment.findUnique({
          where: {
            studentId_academicYearId: {
              studentId: b.student,
              academicYearId: b.year,
            },
          },
        })),
        'Invalid enrolment',
      );
      const old = await tx.feeOrder.findUnique({ where: { key: b.key } });
      if (old) {
        requireFee(
          old.studentId === b.student &&
            old.actor === u.id &&
            old.amount === b.amount &&
            old.scope === b.scope &&
            old.yearId === b.year &&
            JSON.stringify(old.months) === JSON.stringify(b.months),
          'Order conflict',
        );
        return old;
      }
      await payment(tx, b, u.id, {}, true);
      return tx.feeOrder.create({
        data: {
          key: b.key,
          actor: u.id,
          studentId: b.student,
          yearId: b.year,
          scope: b.scope,
          months: b.months,
          amount: b.amount,
          status: 'PROCESSING',
        },
      });
    });
    if (order.url) return { ...order, qr: await QRCode.toDataURL(order.url) };
    const saved = await this.run(r, async (tx) => {
      const latest = await tx.feeOrder.findUniqueOrThrow({
        where: { id: order.id },
      });
      if (latest.url) return latest;
      const link = await provider(auth, 'payment_links', {
        amount: b.amount,
        currency: 'INR',
        accept_partial: false,
        reference_id: order.id,
        description: 'School fees',
        notes: { schoolId, orderId: order.id },
        notify: { sms: false, email: false },
      });
      requireFee(
        link.short_url?.startsWith('https://') && link.id,
        'Payment link unavailable',
      );
      return tx.feeOrder.update({
        where: { id: order.id },
        data: { url: link.short_url, providerId: link.id, status: 'PENDING' },
      });
    });
    return { ...saved, qr: await QRCode.toDataURL(saved.url ?? '') };
  }
  @Post('orders/:id/check')
  async check(@Req() r: Request, @Param('id', ParseUUIDPipe) id: string) {
    const o = await this.run(
      r,
      async (tx, u) => {
        const order = await tx.feeOrder.findUniqueOrThrow({ where: { id } });
        await authorized(tx, u, order.studentId);
        return order;
      },
      false,
    );
    requireFee(o.providerId, 'No payment link');
    return reconcile(
      this.db,
      this.platform,
      r.schoolUser.schoolId,
      o.providerId,
    );
  }
}
function credentials(id: string) {
  const prefix = 'SCHOOL_RZP_' + id.replaceAll('-', '').toUpperCase();
  const key = process.env[prefix + '_ID'],
    secret = process.env[prefix + '_SECRET'],
    hook = process.env[prefix + '_WEBHOOK'];
  return key?.startsWith('rzp_test_') && secret && hook
    ? { basic: Buffer.from(key + ':' + secret).toString('base64'), hook }
    : null;
}
interface Remote {
  id: string;
  short_url?: string;
  notes?: { schoolId: string };
  status: string;
  amount: number;
  currency: string;
  amount_paid?: number;
  reference_id?: string;
  payments?: { payment_id: string; status: string }[];
  method?: string;
  captured?: boolean;
  amount_refunded?: number;
}
async function provider(
  auth: { basic: string },
  path: string,
  body?: object,
): Promise<Remote> {
  const res = await fetch('https://api.razorpay.com/v1/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Authorization: 'Basic ' + auth.basic,
      'Content-Type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(12000),
  });
  if (!res.ok)
    throw new ServiceUnavailableException('Payment provider unavailable');
  return res.json();
}
async function reconcile(
  db: TenantDatabaseClientManager,
  platform: PlatformPrismaService,
  schoolId: string,
  providerId: string,
) {
  const auth = credentials(schoolId);
  requireFee(auth && /^plink_\w+$/.test(providerId), 'Invalid link');
  const link = await provider(auth, 'payment_links/' + providerId);
  requireFee(
    link.id === providerId &&
      link.notes?.schoolId === schoolId &&
      link.currency === 'INR',
    'Order mismatch',
  );
  const p = link.payments?.find((x) => x.status === 'captured');
  const result = p
    ? await provider(auth, 'payments/' + encodeURIComponent(p.payment_id))
    : null;
  return db.withSchoolClient(schoolId, (c) =>
    c.$transaction(
      async (tx) => {
        await lock(tx);
        const o = await tx.feeOrder.findUniqueOrThrow({
          where: { providerId },
        });
        requireFee(
          o.id === link.reference_id && o.amount === link.amount,
          'Invalid order amount',
        );
        if (o.status === 'SUCCESSFUL') return { status: o.status };
        if (link.status !== 'paid') {
          const status =
            link.status === 'expired'
              ? 'EXPIRED'
              : link.status === 'cancelled'
                ? 'FAILED'
                : 'PENDING';
          await tx.feeOrder.update({ where: { id: o.id }, data: { status } });
          return { status };
        }
        requireFee(
          result &&
            result.id === p?.payment_id &&
            result.captured &&
            result.status === 'captured' &&
            result.currency === 'INR' &&
            result.amount === o.amount &&
            !result.amount_refunded &&
            link.amount_paid === o.amount,
          'Unverified payment',
        );
        const user = {
          id: o.actor,
          schoolId,
          permissions: [],
          role: 'PARENT',
          email: '',
        };
        await payment(
          tx,
          {
            student: o.studentId,
            year: o.yearId,
            key: o.id,
            method: result.method === 'upi' ? 'UPI' : 'ONLINE',
            reference: result.id,
            amount: o.amount,
            scope: o.scope,
            months: o.months,
            date: currentDate(),
          },
          o.actor,
          await identity(platform, user),
        );
        await tx.feeOrder.update({
          where: { id: o.id },
          data: { status: 'SUCCESSFUL' },
        });
        return { status: 'SUCCESSFUL' };
      },
      { timeout: 30000 },
    ),
  );
}
@ApiTags('Fee callbacks')
@Controller('school/fee-callback')
export class CallbackController {
  constructor(
    private db: TenantDatabaseClientManager,
    private platform: PlatformPrismaService,
  ) {}
  @Post(':schoolId')
  async hook(
    @Param('schoolId', ParseUUIDPipe) id: string,
    @Req() r: RawBodyRequest<ExpressRequest>,
    @Headers('x-razorpay-signature') sig: string,
  ) {
    const auth = credentials(id);
    if (
      !auth ||
      !r.rawBody ||
      !/^[a-f0-9]{64}$/.test(sig) ||
      !timingSafeEqual(
        createHmac('sha256', auth.hook).update(r.rawBody).digest(),
        Buffer.from(sig, 'hex'),
      )
    )
      throw new ForbiddenException();
    await checkModule(this.platform, id, 'fees');
    const event: { payload?: { payment_link?: { entity?: { id?: string } } } } =
      JSON.parse(r.rawBody.toString('utf8'));
    const link = event.payload?.payment_link?.entity?.id;
    requireFee(link, 'Expected payment link');
    return reconcile(this.db, this.platform, id, link);
  }
}

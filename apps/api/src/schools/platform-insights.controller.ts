import {
  Controller,
  Get,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PlatformAccessTokenGuard } from '../auth/platform-access-token.guard.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { DirectoryQuery } from './dto/console.dto.js';

const day = 86_400_000;
type Bucket = { month: string; value: number };

@ApiTags('Platform reporting')
@ApiBearerAuth()
@UseGuards(PlatformAccessTokenGuard)
@Controller('platform/insights')
export class PlatformInsightsController implements OnApplicationBootstrap, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private sampling = false;
  private readonly logger = new Logger(PlatformInsightsController.name);

  onApplicationBootstrap() {
    void this.sampleDay();
    this.timer = setInterval(() => void this.sampleDay(), 3_600_000);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async sampleDay() {
    if (this.sampling) return;
    this.sampling = true;
    try {
      const date = new Date().toISOString().slice(0, 10);
      const key = 'dashboard.observation.' + date;
      if (await this.db.platformConfig.findUnique({ where: { key }, select: { key: true } })) return;
      const [data, fleet] = await Promise.all([this.insights(), this.fleet()]);
      if (fleet.some((row) => row.students === null || row.tracked === null)) return;
      const value = {
        date,
        active: data.active,
        parents: data.parents,
        students: fleet.reduce((n, row) => n + (row.students ?? 0), 0),
        tracked: fleet.reduce((n, row) => n + (row.tracked ?? 0), 0),
      };
      await this.db.platformConfig.createMany({ data: [{ key, value }], skipDuplicates: true });
    } catch {
      this.logger.warn('Daily dashboard observation deferred until the next sample.');
    } finally {
      this.sampling = false;
    }
  }
  constructor(
    private readonly db: PlatformPrismaService,
    private readonly tenants: TenantDatabaseClientManager,
  ) {}

  @Get()
  async insights() {
    const now = new Date();
    const month = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 11, 1));
    const today = new Date(now.toISOString().slice(0, 10));
    const fiscal = new Date(Date.UTC(now.getUTCFullYear() - Number(now.getUTCMonth() < 3), 3, 1));
    const earlier = new Date(now);
    earlier.setUTCFullYear(earlier.getUTCFullYear() - 1);
    const priorFiscal = new Date(Date.UTC(fiscal.getUTCFullYear() - 1, 3, 1));
    const priorMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
      .toISOString()
      .slice(0, 7);
    const [
      previous,
      priorReceipts,
      priorFees,
      revenue,
      ytd,
      schoolMonths,
      baseline,
      plans,
      subscriptions,
      activity,
      renewals,
      overdueJobs,
      parents,
    ] = await this.db.$transaction(
      [
        this.db.platformConfig.findFirst({
          where: { key: { startsWith: 'dashboard.observation.' + priorMonth } },
          orderBy: { key: 'desc' },
          select: { value: true },
        }),
        this.db.subscriptionInvoice.aggregate({
          where: { status: 'PAID', currency: 'INR', paidAt: { gte: priorFiscal, lte: earlier } },
          _sum: { amount: true },
        }),
        this.db.providerSettlement.aggregate({
          where: { settledAt: { gte: priorFiscal, lte: earlier } },
          _sum: { platformFee: true },
        }),
        this.db.$queryRaw<Bucket[]>`SELECT to_char(at,'YYYY-MM') AS month,sum(amount)::float8 AS value FROM (
        SELECT "paidAt" AT TIME ZONE 'UTC' AS at, amount FROM "SubscriptionInvoice" WHERE status='PAID' AND currency='INR' AND "paidAt" BETWEEN ${first} AND ${now}
        UNION ALL SELECT "settledAt"::timestamp,"platformFee" FROM "ProviderSettlement" WHERE "settledAt" BETWEEN ${first} AND ${now}
      ) receipts GROUP BY 1 ORDER BY 1`,
        this.db.$queryRaw<
          { value: number }[]
        >`SELECT (COALESCE((SELECT SUM(amount) FROM "SubscriptionInvoice" WHERE status='PAID' AND currency='INR' AND "paidAt" BETWEEN ${fiscal} AND ${now}),0) +
        COALESCE((SELECT SUM("platformFee") FROM "ProviderSettlement" WHERE "settledAt" BETWEEN ${fiscal} AND ${now}),0))::float8 AS value`,
        this.db.$queryRaw<
          Bucket[]
        >`SELECT to_char("createdAt" AT TIME ZONE 'UTC','YYYY-MM') AS month,count(*)::integer AS value FROM "School" WHERE "createdAt" BETWEEN ${first} AND ${now} GROUP BY 1`,
        this.db.school.count({ where: { createdAt: { lt: first } } }),
        this.db.subscriptionPlan.findMany({
          orderBy: { minimumStudentCount: 'asc' },
          select: { id: true, name: true },
        }),
        this.db.schoolSubscription.groupBy({
          by: ['planId'],
          where: { status: 'ACTIVE', OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
          _count: true,
        }),
        this.db.platformAuditLog.findMany({
          take: 5,
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          select: { id: true, action: true, createdAt: true, school: { select: { name: true } } },
        }),
        this.db.schoolSubscription.findMany({
          where: {
            status: { in: ['ACTIVE', 'TRIAL'] },
            nextRenewalAt: { gte: today, lt: new Date(+today + 60 * day) },
          },
          orderBy: { nextRenewalAt: 'asc' },
          select: { schoolId: true, nextRenewalAt: true, school: { select: { name: true } } },
        }),
        this.db.provisioningJob.count({ where: { status: 'FAILED' } }),
        this.db.parentSubscriptionTerm.count({
          where: {
            endsAt: { gt: now },
            membership: {
              status: 'ACTIVE',
              role: { code: 'PARENT' },
              school: { status: 'ACTIVE' },
              platformUser: { isActive: true },
            },
          },
        }),
      ],
      { isolationLevel: 'RepeatableRead' },
    );
    let registered = baseline;
    const series = Array.from({ length: 12 }, (_, i) => {
      const key = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + i, 1))
        .toISOString()
        .slice(0, 7);
      registered += schoolMonths.find((row) => row.month === key)?.value ?? 0;
      return { key, schools: registered, revenue: revenue.find((row) => row.month === key)?.value ?? 0 };
    });
    const distribution = plans.map((p) => ({
      name: p.name,
      count: subscriptions.find((s) => s.planId === p.id)?._count ?? 0,
    }));
    const active = distribution.reduce((sum, p) => sum + p.count, 0);
    distribution.push({ name: 'No active plan', count: Math.max(0, registered - active) });
    return {
      asOf: now,
      fiscalStart: fiscal,
      previous: previous?.value ?? null,
      priorRevenue: Number(priorFees._sum.platformFee ?? 0) + Number(priorReceipts._sum.amount ?? 0),
      series,
      registered,
      active,
      parents,
      ytd: ytd[0].value,
      distribution,
      activity,
      overdueJobs,
      newSchools: schoolMonths.find((s) => s.month === month.toISOString().slice(0, 7))?.value ?? 0,
      renewals: Array.from({ length: 4 }, (_, i) => {
        const start = new Date(+today + i * 15 * day),
          end = new Date(+start + 15 * day);
        return {
          start,
          end: new Date(+end - day),
          schools: renewals
            .filter((r) => r.nextRenewalAt && r.nextRenewalAt >= start && r.nextRenewalAt < end)
            .map((r) => ({ id: r.schoolId, name: r.school.name })),
        };
      }),
    };
  }

  private fleetCache?: {
    until: number;
    result: Promise<
      { id: string; name: string; students: number | null; buses: number | null; tracked: number | null }[]
    >;
  };
  @Get('fleet')
  fleet() {
    if (this.fleetCache && this.fleetCache.until > Date.now()) return this.fleetCache.result;
    const result = this.readFleet().catch((error: unknown) => {
      this.fleetCache = undefined;
      throw error;
    });
    this.fleetCache = { until: Date.now() + 60_000, result };
    return result;
  }

  private async readFleet() {
    const schools = await this.db.school.findMany({
      where: { status: 'ACTIVE' },
      orderBy: { name: 'asc' },
      select: { id: true, name: true },
    });
    const rows: {
      id: string;
      name: string;
      students: number | null;
      buses: number | null;
      tracked: number | null;
    }[] = [];
    for (let i = 0; i < schools.length; i += 3) {
      rows.push(
        ...(await Promise.all(
          schools.slice(i, i + 3).map(async (school) => {
            try {
              const [students, vehicles] = await this.tenants.withSchoolClient(school.id, (db) =>
                db.$transaction([
                  db.student.count({ where: { status: 'ACTIVE' } }),
                  db.transportVehicle.findMany({
                    where: { vehicleType: 'BUS', status: 'ACTIVE' },
                    select: { id: true },
                  }),
                ]),
              );
              const tracked = await this.db.busGpsDevice.count({
                where: {
                  schoolId: school.id,
                  vehicleId: { in: vehicles.map((v) => v.id) },
                  lastFixAt: { gte: new Date(Date.now() - 15 * 60_000) },
                },
              });
              return { ...school, students, buses: vehicles.length, tracked };
            } catch {
              return { ...school, students: null, buses: null, tracked: null };
            }
          }),
        )),
      );
    }
    return rows;
  }

  @Get('search')
  async search(@Query() q: DirectoryQuery) {
    if (!q.search.trim()) return [];
    const filter = { contains: q.search.trim(), mode: 'insensitive' as const };
    const [schools, users, plans, transactions, invoices] = await this.db.$transaction([
      this.db.school.findMany({
        where: { OR: [{ name: filter }, { slug: filter }] },
        take: 12,
        orderBy: { name: 'asc' },
        select: { id: true, name: true },
      }),
      this.db.platformUser.findMany({
        where: {
          platformRole: 'SUPER_ADMIN',
          OR: [{ firstName: filter }, { lastName: filter }, { email: filter }],
        },
        take: 12,
        select: { id: true, email: true },
      }),
      this.db.schoolSubscription.findMany({
        where: { OR: [{ plan: { name: filter } }, { school: { name: filter } }] },
        take: 12,
        select: { schoolId: true, school: { select: { name: true } }, plan: { select: { name: true } } },
      }),
      this.db.providerSettlement.findMany({
        where: { OR: [{ statementRef: filter }, { transferRef: filter }] },
        take: 12,
        select: { schoolId: true, statementRef: true },
      }),
      this.db.subscriptionInvoice.findMany({
        where: { invoiceNumber: filter },
        take: 12,
        select: { invoiceNumber: true, subscription: { select: { schoolId: true } } },
      }),
    ]);
    return [
      ...schools.map((s) => ({ kind: 'School', label: s.name, path: '/platform/schools/' + s.id })),
      ...users.map((u) => ({
        kind: 'Administrator',
        label: u.email,
        path: '/platform/users',
        search: u.email,
      })),
      ...plans.map((p) => ({
        kind: 'Subscription',
        label: p.school.name + ' · ' + p.plan.name,
        path: '/platform/schools/' + p.schoolId,
      })),
      ...transactions.map((t) => ({ kind: 'Settlement', label: t.statementRef, path: '/platform/finance' })),
      ...invoices.map((i) => ({
        kind: 'Invoice',
        label: i.invoiceNumber,
        path: '/platform/schools/' + i.subscription.schoolId,
      })),
    ];
  }
}

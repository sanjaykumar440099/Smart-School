import { BadRequestException, Controller, Get, NotFoundException, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Prisma } from '@smart-school/database-clients/school';
import { PlatformRoles, PlatformAccessTokenGuard } from '../auth/platform-access-token.guard.js';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { LedgerReportQuery } from './dto/ledger-report.dto.js';

type School = { id: string; name: string };
type Entry = { key: string; kind: string; status: string; reference: string; amount: string; at: string };
type Ledger = { entries: Entry[]; gross: bigint; refunds: bigint; count: number };
const PAGE = 25;

@ApiTags('Platform reporting')
@ApiBearerAuth()
@PlatformRoles('PLATFORM_BILLING')
@UseGuards(PlatformAccessTokenGuard)
@Controller('platform/console/finance')
export class PlatformLedgerController {
  constructor(
    private db: PlatformPrismaService,
    private tenants: TenantDatabaseClientManager,
  ) {}

  @Get('ledger')
  @ApiOperation({
    summary: 'Search recorded collections and refunds across active school ledgers (UTC dates)',
  })
  async report(@Query() q: LedgerReportQuery) {
    const start = new Date(q.from);
    const end = new Date(new Date(q.to).getTime() + 86400000);
    if (+end <= +start || +end - +start > 366 * 86400000)
      throw new BadRequestException('Select a period of 1 to 366 days.');
    const schools = await this.db.school.findMany({
      where: { status: 'ACTIVE' },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
      select: { id: true, name: true },
    });
    const selected = schools.filter((s) => !q.schoolId || s.id === q.schoolId);
    if (q.schoolId && !selected.length) throw new NotFoundException('Active school not found.');
    const unavailable: School[] = [];
    let gross = 0n,
      refunds = 0n,
      count = 0;
    let entries: (Entry & { school: School })[] = [];
    const term = q.search?.trim() ?? '';
    for (let i = 0; i < selected.length; i += 3) {
      const batch = await Promise.all(
        selected.slice(i, i + 3).map(async (school) => {
          try {
            const [result] = await this.tenants.withSchoolClient(school.id, (db) =>
              db.$queryRaw<Ledger[]>(Prisma.sql`
            WITH ledger AS (
              SELECT id, 'Collection' AS kind, status::text, "receiptNumber" AS reference, amount, "receivedAt" AS at
              FROM "FeePayment" WHERE "receivedAt" >= ${start} AND "receivedAt" < ${end}
              UNION ALL
              SELECT id, 'Refund', 'RECORDED', "refundNumber", amount, "refundedAt"
              FROM "FeeRefund" WHERE "refundedAt" >= ${start} AND "refundedAt" < ${end}
            ), matched AS (
              SELECT *, (to_char(at AT TIME ZONE 'UTC','YYYYMMDDHH24MISSUS') || ':' || ${school.id}::text || ':' || id::text || ':' || left(kind,1)) COLLATE "C" AS key
              FROM ledger WHERE (${q.kind ?? ''} = '' OR kind = ${q.kind ?? ''})
                AND (${q.status ?? ''} = '' OR status = ${q.status ?? ''})
                AND strpos(lower(reference), lower(${term})) > 0
            ), page AS (
              SELECT key, kind, status, reference, amount::text, at FROM matched
              WHERE ${q.before ?? ''} = '' OR key < ${q.before ?? ''} ORDER BY key DESC LIMIT 26
            )
            SELECT coalesce((SELECT jsonb_agg(to_jsonb(page) ORDER BY key DESC) FROM page), '[]') AS entries,
              coalesce(sum(amount*100) FILTER (WHERE kind='Collection'),0)::bigint AS gross,
              coalesce(sum(amount*100) FILTER (WHERE kind='Refund'),0)::bigint AS refunds, count(*)::int AS count FROM matched
          `),
            );
            return { school, result };
          } catch {
            return { school, result: null };
          }
        }),
      );
      for (const { school, result } of batch) {
        if (!result) {
          unavailable.push(school);
          continue;
        }
        gross += result.gross;
        refunds += result.refunds;
        count += result.count;
        entries.push(...result.entries.map((row) => ({ ...row, school })));
      }
      entries.sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
      entries = entries.slice(0, PAGE + 1);
    }
    const allUnavailable = selected.length > 0 && selected.length === unavailable.length;
    const money = (cents: bigint) => allUnavailable ? null : new Prisma.Decimal(cents.toString()).div(100).toFixed(2);
    return {
      schools,
      unavailable,
      count,
      collections: money(gross),
      refunds: money(refunds),
      net: money(gross - refunds),
      entries: entries.slice(0, PAGE),
      next: entries.length > PAGE ? entries[PAGE - 1].key : null,
    };
  }
}

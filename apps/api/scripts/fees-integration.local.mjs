import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as Platform } from '@smart-school/database-clients/platform';
import { PrismaClient as School } from '@smart-school/database-clients/school';
config({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});
const p = new URL(process.env.PLATFORM_DATABASE_URL),
  u = new URL(process.env.PLATFORM_DB_ADMIN_URL);
if (
  !process.argv.includes('--local-demo') ||
  process.env.NODE_ENV !== 'development' ||
  [p, u].some(
    (x) =>
      !['localhost', '127.0.0.1'].includes(x.hostname) || x.port !== '15432',
  ) ||
  p.pathname != '/smart_school_platform'
)
  throw Error('Verified local development only');
const db = new Platform({
  adapter: new PrismaPg({ connectionString: p.href }),
});
const dockerId = execFileSync('docker', [
  'exec',
  'smart-school-platform-db-1',
  'psql',
  '-U',
  'smart_school',
  '-d',
  'postgres',
  '-Atc',
  'select system_identifier from pg_control_system()',
])
  .toString()
  .trim();
async function verify(c) {
  if (
    (
      await c.$queryRaw`select system_identifier::text id from pg_control_system()`
    )[0].id !== dockerId
  )
    throw Error('Not local Docker');
}
await verify(db);
const schoolId = 'd47ba3ae-ca94-427d-9aa3-87fbc4bbeff2';
await db.schoolDomain.findFirstOrThrow({
  where: {
    schoolId,
    hostname: 'green-valley-school.localhost',
    verifiedAt: { not: null },
  },
});
u.pathname = '/ss_' + schoolId.replaceAll('-', '');
const c = new School({ adapter: new PrismaPg({ connectionString: u.href }) });
await verify(c);
await c.schoolDatabaseMetadata.findUniqueOrThrow({ where: { schoolId } });
const id = (k) =>
  createHash('sha256')
    .update(schoolId + ':transport-demo:' + k)
    .digest('hex')
    .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');
const createdBy = (
  await db.schoolMembership.findFirstOrThrow({
    where: { schoolId, role: { code: 'SCHOOL_ADMIN' }, status: 'ACTIVE' },
  })
).platformUserId;

const section = await c.section.findFirstOrThrow({
  where: { name: 'A', schoolClass: { name: '1' } },
});
const year = await c.academicYear.findFirstOrThrow({
  where: { name: '2026-2027' },
});
import assert from 'node:assert/strict';
import { payment, discount, rideFees } from '../dist/fees/ledger.js';
import { currentDate } from '../dist/fees/fee-math.js';
import {
  reminders,
  LedgerController,
  CallbackController,
} from '../dist/fees/ledger.controller.js';
try {
  const pupil = (n) => id('feePupil' + (n - 101));
  const row = async (n, period, scope) =>
    c.feeInvoice.findFirstOrThrow({
      where: {
        studentId: pupil(n),
        billingMonth: '2026-' + period,
        feeScope: scope,
      },
    });
  for (const [n, a, b] of [
    [101, 500, 0],
    [102, 500, 300],
    [103, 400, 400],
    [104, 300, 300],
    [105, 400, 0],
    [110, 400, 300],
  ]) {
    assert.equal(Number((await row(n, '04', 'ACADEMIC')).totalAmount), a);
    if (b)
      assert.equal(Number((await row(n, '04', 'TRANSPORT')).totalAmount), b);
    else
      assert.equal(
        await c.feeInvoice.count({
          where: { studentId: pupil(n), feeScope: 'TRANSPORT' },
        }),
        0,
      );
  }
  for (const [n, values] of [
    [101, [500, 0, 0]],
    [102, [500, 0, 0]],
    [106, [400, 0, 0]],
    [107, [500, 100, 0]],
    [108, [500, 500, 300]],
    [109, [500, 500, 500]],
    [110, [400, 300, 0]],
  ]) {
    for (const [i, v] of values.entries())
      assert.equal(
        Number((await row(n, '0' + (4 + i), 'ACADEMIC')).paidAmount),
        v,
      );
  }
  assert.equal(Number((await row(102, '04', 'TRANSPORT')).paidAmount), 100);
  const prior = await c.feeCollection.findMany({
    where: { studentId: pupil(110) },
    orderBy: { createdAt: 'asc' },
  });
  assert.equal(
    prior[0].snapshot.lines.find((l) => l.scope === 'TRANSPORT').balance,
    25000,
  );
  assert.equal(
    await c.feeInvoice.count({
      where: {
        studentId: pupil(110),
        feeScope: 'TRANSPORT',
        billingMonth: { gte: '2027-02' },
        totalAmount: { gt: 0 },
      },
    }),
    0,
  );
  console.log(
    'Confirmed demo amounts, allocation, historical snapshot and future cancellation',
  );
  const r = await c.feeCollection.findFirstOrThrow({
    where: { studentId: pupil(102), amount: 60000 },
  });
  const body = {
    key: r.requestKey,
    student: pupil(102),
    year: year.id,
    scope: 'ALL',
    months: [],
    date: r.receivedAt.toISOString().slice(0, 10),
    amount: r.amount,
    method: r.method,
    note: '',
  };
  const attempts = await Promise.all(
    [1, 2, 3].map(() => c.$transaction((tx) => payment(tx, body, r.actor, {}))),
  );
  assert.ok(attempts.every((x) => x.id === r.id));
  await assert.rejects(
    c.$transaction((tx) => payment(tx, { ...body, amount: 1 }, r.actor, {})),
    /key already used/,
  );
  assert.equal(
    await c.feeCollection.count({ where: { requestKey: body.key } }),
    1,
  );
  const controller = new LedgerController(
    { withSchoolClient: (_, fn) => fn(c) },
    db,
    null,
  );
  const parent = {
    schoolUser: { id: id('parent'), schoolId, role: 'PARENT', permissions: [] },
  };
  await assert.rejects(
    controller.receipt(parent, prior[0].id, 'en', 'A4'),
    (e) => e.status === 403,
  );
  await assert.rejects(
    new CallbackController(null, null).hook(
      schoolId,
      { rawBody: Buffer.from('{}') },
      'invalid',
    ),
    (e) => e.status === 403,
  );
  console.log(
    'Verified concurrent replay, request conflict, receipt isolation and invalid callback rejection',
  );
  const marker = Error('rollback');
  await assert.rejects(
    c.$transaction(
      async (tx) => {
        const first = await reminders(tx, year.id, [pupil(102)]);
        assert.equal((await reminders(tx, year.id, [pupil(102)])).sent, 0);
        console.log('Reminder repeat deduplicated', first.sent);
        
        const post=(num,amount,tag)=>payment(tx,{...body,student:pupil(num),amount:amount*100,key:id(tag),date:currentDate()},createdBy,{})
        const later=await post(106,550,'later')
        const discounted=await post(105,500,'discounted')
        const dueFor=(receipt,month)=>receipt.snapshot.lines.filter(x=>x.period===month).reduce((n,x)=>n+x.balance,0)
        assert.equal(dueFor(later,'2026-05'),5000)
        assert.equal(dueFor(discounted,'2026-05'),30000)
        const pieces=[]
        for(const [i,n] of [200,150,150].entries())pieces.push(await post(101,n,'parts'+i))
        assert.equal(new Set(pieces.map(x=>x.number)).size,3)
        assert.equal(dueFor(pieces[2],'2026-05'),0)
        console.log('Prior due, discounted carryover and three distinct partial receipts passed')
        const student = pupil(104);
        await discount(
          tx,
          {
            student,
            year: year.id,
            months: ['2026-04'],
            scope: 'TRANSPORT',
            kind: 'WAIVE',
            components: [],
            value: 0,
            reason: 'Integration test',
          },
          createdBy,
          false,
        );
        const bills = await tx.feeInvoice.findMany({
          where: { studentId: student, billingMonth: '2026-04' },
        });
        assert.equal(
          Number(bills.find((x) => x.feeScope === 'TRANSPORT').totalAmount),
          0,
        );
        assert.equal(
          Number(bills.find((x) => x.feeScope === 'ACADEMIC').totalAmount),
          300,
        );
        const other = pupil(103);
        const tender = await payment(
          tx,
          {
            ...body,
            date: currentDate(),
            student: other,
            key: id('rollback-advance'),
            amount: 1000000,
          },
          createdBy,
          {},
        );
        assert.equal(tender.available, 40000);
        const ride = await tx.studentTransportAllocation.findFirstOrThrow({
          where: { studentId: other },
        });
        await rideFees(tx, ride.id, createdBy, '2027-02', true);
        const credits = await tx.feeCollection.aggregate({
          where: { studentId: other },
          _sum: { available: true },
        });
        assert.equal(credits._sum.available, 120000);
        await rideFees(tx, ride.id, createdBy, '2027-02');
        assert.equal(
          (
            await tx.feeCollection.aggregate({
              where: { studentId: other },
              _sum: { available: true },
            })
          )._sum.available,
          40000,
        );
        throw marker;
      },
      { timeout: 60000 },
    ),
    (e) => e === marker,
  );
  assert.equal(
    await c.feeCollection.count({
      where: { requestKey: id('rollback-advance') },
    }),
    0,
  );
  console.log(
    'Passed waiver, independent concessions, advance credit, stop, restoration, rollback',
  );
} finally {
  await c.$disconnect();
  await db.$disconnect();
}

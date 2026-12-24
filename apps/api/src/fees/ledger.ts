import type { Prisma } from '@smart-school/database-clients/school';
import { randomUUID, createHash } from 'node:crypto';
import {
  calendar,
  cents,
  currentDate,
  decimal,
  distribute,

  month,
  reduceFees,
  requireFee,
  type Line,
} from './fee-math.js';
import type { Tender, Plan, Discount } from './ledger.dto.js';
export type Tx = Prisma.TransactionClient;
export const json = (v: unknown): Prisma.InputJsonValue =>
  JSON.parse(JSON.stringify(v));
export async function lock(tx: Tx) {
  await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext('school-fees'))`;
}
export const invoices = {
  items: { orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] },
} satisfies Prisma.FeeInvoiceInclude;
type Invoice = Prisma.FeeInvoiceGetPayload<{ include: typeof invoices }>;
export function lines(i: Invoice): Line[] {
  let paid = cents(i.paidAmount);
  const period = i.billingMonth ?? month(i.dueDate);
  const raw = i.items.map((x) => ({
    name: x.feeName,
    net: cents(x.amount),
    discount: x.concessionPaise,
    original: x.originalPaise ?? cents(x.amount),
  }));
  if (raw.reduce((s, x) => s + x.net, 0) !== cents(i.totalAmount))
    raw.splice(0, raw.length, {
      name: i.installmentLabel,
      original: cents(i.totalAmount),
      discount: 0,
      net: cents(i.totalAmount),
    });
  return raw.map((x) => {
    const part = Math.min(paid, x.net);
    paid -= part;
    return {
      invoice: i.id,
      period,
      scope:
        i.feeScope ??
        (i.invoiceNumber.startsWith('TR-') ? 'TRANSPORT' : 'ACADEMIC'),
      name: x.name,
      original: x.original,
      discount: x.discount,
      paid: part,
      journey: i.journey,
      dueDate: i.dueDate.toISOString().slice(0, 10),
    };
  });
}
const load = async (tx: Tx, studentId: string, academicYearId: string) =>
  (
    await tx.feeInvoice.findMany({
      where: { studentId, academicYearId, status: { not: 'CANCELLED' } },
      include: invoices,
      orderBy: { dueDate: 'asc' },
    })
  ).flatMap(lines);
export async function notify(
  tx: Tx,
  studentId: string,
  key: string,
  body: string,
  bodyHi: string,
) {
  const parents = await tx.portalGuardianAccount.findMany({
    where: { guardian: { students: { some: { studentId } } } },
    select: { platformUserId: true },
  });
  return (
    await tx.schoolNotification.createMany({
      skipDuplicates: true,
      data: parents.map((p) => ({
        userId: p.platformUserId,
        dedupeKey: 'fee:' + studentId + ':' + key,
        kind: 'FEES',
        title: 'School fees',
        titleHi: 'विद्यालय शुल्क',
        body,
        bodyHi,
        target: '/school/portal',
      })),
    })
  ).count;
}
export async function audit(
  tx: Tx,
  actorUserId: string,
  action: string,
  entityId: string,
  details: unknown,
) {
  await tx.schoolAuditLog.create({
    data: {
      actorUserId,
      action: 'fees.' + action,
      entityType: 'FeeLedger',
      entityId,
      metadata: json(details),
    },
  });
}
type Charge = {
  name: string;
  original: number;
  discount: number;
  scope: string;
};
type Key = { studentId: string; academicYearId: string };
type Rider = {
  id: string;
  bus: string;
  route: string;
  stop: string;
  concession: number;
  routeId: string;
};
const state = (total: number, paid: number) =>
  paid === total
    ? ('PAID' as const)
    : paid
      ? ('PARTIALLY_PAID' as const)
      : ('ISSUED' as const);
async function writeBill(
  tx: Tx,
  key: Key,
  period: string,
  parts: Charge[],
  actor: string,
  ride?: Rider,
  force = false,
) {
  const scope = ride ? 'TRANSPORT' : 'ACADEMIC';
  const installmentNumber =
    Number(period.replace('-', '')) + (ride ? 0 : 1000000);
  const old = await tx.feeInvoice.findUnique({
    where: {
      studentId_academicYearId_installmentNumber: { ...key, installmentNumber },
    },
    include: invoices,
  });
  if(ride && old && !old.billingMonth && old.invoiceNumber==='TR-'+period+'-'+key.studentId) return;
  requireFee(
    !old || (old.billingMonth === period && old.feeScope === scope),
    'Existing invoice uses this installment',
  );
  if (old && !ride && !force && cents(old.paidAmount) > 0) return;
  if (!old && !parts.length) return;
  const total = parts.reduce((a, x) => a + x.original - x.discount, 0);
  const before = old ? cents(old.paidAmount) : 0;
  const paid = Math.min(before, total);
  if (old && before > total) {
    const excess = before - total;
    const credit = await tx.feeCollection.create({
      data: {
        studentId: key.studentId,
        yearId: key.academicYearId,
        actor,
        scope,
        requestKey: randomUUID(),
        method: 'ADJUSTMENT',
        amount: 0,
        available: excess,
        fingerprint: old.id,
        snapshot: json({ period, excess, invoice: old.id }),
        receivedAt: new Date(),
      },
    });
    await audit(tx, actor, 'credit', credit.id, { invoice: old.id, excess });
  }
  const items = [];
  for (const p of parts) {
    const name = p.name,
      code = ride
        ? 'TRANSPORT'
        : 'AC-' +
          createHash('sha256')
            .update(name.toLowerCase())
            .digest('hex')
            .slice(0, 18);
    const cat = await tx.feeCategory.upsert({
      where: { code },
      update: {},
      create: { code, name },
    });
    const filter = {
      categoryId: cat.id,
      academicYearId: key.academicYearId,
      name,
      totalAmount: decimal(p.original),
      isActive: false,
    };
    const structure =
      (await tx.feeStructure.findFirst({ where: filter })) ??
      (await tx.feeStructure.create({ data: filter }));
    items.push({
      createdAt: new Date(Date.now() + items.length),
      feeStructureId: structure.id,
      categoryName: cat.name,
      feeName: name,
      originalPaise: p.original,
      concessionPaise: p.discount,
      amount: decimal(p.original - p.discount),
    });
  }
  const day =
    (await tx.feeSettings.findUnique({ where: { id: 1 } }))?.dueDay ?? 10;
  const fields = {
    ...key,
    billingMonth: period,
    feeScope: scope,
    rideId: ride?.id,
    journey: ride ? json(ride) : undefined,
    installmentNumber,
    installmentLabel: period,
    dueDate:
      old?.dueDate ?? new Date(period + '-' + String(day).padStart(2, '0')),
    totalAmount: decimal(total),
    paidAmount: decimal(paid),
    status: state(total, paid),
    items: { create: items },
  };
  if (old) {
    await audit(tx, actor, 'adjust', old.id, {
      previous: lines(old),
      next: parts,
    });
    await tx.feeInvoice.update({
      where: { id: old.id },
      data: { ...fields, items: { deleteMany: {}, create: items } },
    });
  } else
    await tx.feeInvoice.create({
      data: { ...fields, invoiceNumber: 'M-' + randomUUID() },
    });
}
type Part = ReturnType<typeof distribute>['split'][number];
async function book(
  tx: Tx,
  split: Part[],
  actor: string,
  collectionId: string,
  method: string,
  receivedAt: Date,
) {
  for (const invoiceId of new Set(
    split.filter((x) => x.applied).map((x) => x.invoice),
  )) {
    const batch = split.filter((x) => x.invoice === invoiceId);
    const sum = batch.reduce((a, x) => a + x.applied, 0);
    const paid = batch.reduce((a, x) => a + x.applied + x.paid, 0);
    const total = batch.reduce((a, x) => a + x.original - x.discount, 0);
    await tx.feeInvoice.update({
      where: { id: invoiceId },
      data: { paidAmount: decimal(paid), status: state(total, paid) },
    });
    const id = randomUUID();
    await tx.feePayment.create({
      data: {
        invoiceId,
        receiptNumber: 'ALLOC-' + id,
        idempotencyKey: id,
        collectionId,
        split: json(batch),
        amount: decimal(sum),
        receivedBy: actor,
        receivedAt,
        method:
          method === 'CASH' || method === 'BANK_TRANSFER' || method === 'CHEQUE'
            ? method
            : method === 'UPI'
              ? 'UPI_MANUAL'
              : 'OTHER',
      },
    });
  }
}
async function applyCredit(tx: Tx, key: Key, actor: string) {
  const credits = await tx.feeCollection.findMany({
    where: {
      studentId: key.studentId,
      yearId: key.academicYearId,
      available: { gt: 0 },
    },
    orderBy: { createdAt: 'asc' },
  });
  for (const c of credits) {
    const { split, remaining } = distribute(
      await load(tx, key.studentId, key.academicYearId),
      c.available,
      c.scope,
    );
    if (remaining === c.available) continue;
    await book(tx, split, actor, c.id, 'CREDIT', new Date());
    await tx.feeCollection.update({
      where: { id: c.id },
      data: { available: remaining },
    });
    await audit(tx, actor, 'apply-credit', c.id, {
      amount: c.available - remaining,
      split: split.filter((x) => x.applied),
    });
  }
}
const rulesFor = async (tx: Tx, key: Key, period: string) =>
  tx.feeConcession.findMany({
    where: {
      studentId: key.studentId,
      yearId: key.academicYearId,
      months: { has: period },
    },
    orderBy: { createdAt: 'desc' },
  });
async function reprice(
  tx: Tx,
  key: Key,
  period: string,
  actor: string,
  changes: { academic?: Charge[]; ride?: Rider; transport?: Charge[] },
  proposed?: Discount,
  preview = false,
) {
  const bills = await tx.feeInvoice.findMany({
    where: { ...key, billingMonth: period },
    include: invoices,
  });
  const a = bills.find((i) => i.feeScope === 'ACADEMIC'),
    t = bills.find((i) => i.feeScope === 'TRANSPORT');
  const ride = changes.ride ?? (t?.journey as Rider | undefined);
  const academic =
    changes.academic ?? (a ? lines(a).map((x) => ({ ...x, discount: 0 })) : []);
  const transport =
    changes.transport ??
    (t ? lines(t).map((x) => ({ ...x, discount: ride?.concession ?? 0 })) : []);
  const history = await rulesFor(tx, key, period);
  const rules = proposed ? [proposed, ...history] : history;
  const both = [...academic, ...transport];
  const claimed = new Set<string>();
  for (const rule of rules) {
    const scopes = ['ACADEMIC', 'TRANSPORT'].filter(
      (k) => !claimed.has(k) && (rule.scope === 'ALL' || rule.scope === k),
    );
    scopes.forEach((k) => claimed.add(k));
    if (!scopes.length || rule.kind === 'REMOVE') continue;
    const eligible = both.filter(
      (part) =>
        scopes.includes(part.scope) &&
        (!rule.components.length || rule.components.includes(part.name)),
    );
    const excess = reduceFees(eligible, rule);
    if (rule === proposed)
      requireFee(
        eligible.length && !excess,
        'Discount exceeds eligible fee or no matching component',
      );
  }
  const shared = rules.some((r) => r.scope === 'ALL');
  if (!preview) {
    if (
      (changes.academic || proposed || shared) &&
      (!a || !cents(a.paidAmount) || proposed)
    )
      await writeBill(tx, key, period, academic, actor, undefined, !!proposed);
    if (ride && (changes.transport || proposed || shared))
      await writeBill(tx, key, period, transport, actor, ride);
  }
  return { period, parts: both };
}
export async function discount(
  tx: Tx,
  b: Discount,
  actor: string,
  preview: boolean,
) {
  requireFee(
    b.months.length &&
      (b.kind !== 'PERCENT' || b.value <= 10000) &&
      (!['FIXED', 'PERCENT'].includes(b.kind) || b.value > 0),
    'Invalid discount',
  );
  const key = { studentId: b.student, academicYearId: b.year };
  const results = [];
  for (const period of b.months) {
    const rows = await tx.feeInvoice.findMany({
      where: { ...key, billingMonth: period },
      select: { paidAmount: true },
    });
    requireFee(
      rows.length && rows.every((x) => !cents(x.paidAmount)),
      'Choose unpaid months',
    );
    results.push(await reprice(tx, key, period, actor, {}, b, preview));
  }
  if (!preview) {
    const { student, year, ...rule } = b;
    const entry = await tx.feeConcession.create({
      data: { ...rule, studentId: student, yearId: year, actor },
    });
    await audit(tx, actor, 'discount', entry.id, b);
    await applyCredit(tx, key, actor);
    await notify(
      tx,
      student,
      entry.id,
      'Fee concession updated for ' + b.months.join(', '),
      'शुल्क छूट बदली गई · ' + b.months.join(', '),
    );
  }
  return results;
}
export async function plan(
  tx: Tx,
  b: Plan,
  actor: string,
  preview: boolean,
  only?: string,
) {
  const year = await tx.academicYear.findUniqueOrThrow({
    where: { id: b.year },
  });
  const months = calendar(year);
  requireFee(
    months.includes(b.effective) &&
      b.heads.every(
        (h) =>
          h.months.every((m) => months.includes(m)) &&
          !/transport|परिवहन/i.test(h.name),
      ) &&
      new Set(b.heads.map((h) => h.name.trim().toLowerCase())).size ===
        b.heads.length,
    'Invalid months or duplicate fee heads',
  );
  if (b.sectionId) requireFee(await tx.section.count({ where:{id:b.sectionId,schoolClassId:b.classId} }), 'Section does not belong to class');
  const enrollments = await tx.studentEnrollment.findMany({
    where: {
      academicYearId: b.year,
      section: { schoolClassId: b.classId },
      sectionId: b.sectionId,
      status: 'ACTIVE',
      student: { status: 'ACTIVE' },
      studentId: only,
    },
    include: { student: true },
  });
  const result = [];
  for (const e of enrollments) {
    const key = { studentId: e.studentId, academicYearId: b.year };
    const fresh = e.student.admittedAt >= year.startDate;
    const first =
      months.find((m) => m >= month(e.student.admittedAt)) ?? '9999-12';
    const periods = months.filter((m) => m >= b.effective && m >= first);
    const existing = await tx.feeInvoice.findMany({
      where: { ...key, status: { not: 'CANCELLED' } },
      include: invoices,
    });
    let total = 0;
    for (const period of periods) {
      if (
        existing.some(
          (i) =>
            i.billingMonth === period &&
            i.feeScope === 'ACADEMIC' &&
            cents(i.paidAmount),
        )
      )
        continue;
      const applicable = b.heads.filter(
        (h) =>
          h.months.includes(period) &&
          (h.audience === 'ALL' || (h.audience === 'NEW') === fresh) &&
          (!['ONCE', 'YEARLY'].includes(h.frequency) ||
            (period ===
              h.months
                .filter((m) => m >= first && m >= b.effective)
                .sort()[0] &&
              !existing.some(
                (i) =>
                  i.billingMonth &&
                  i.billingMonth < period &&
                  i.items.some((x) => x.feeName === h.name),
              ))),
      );
      const academic = applicable.map((h) => ({
        name: h.name.trim(),
        original: h.amount,
        discount: 0,
        scope: 'ACADEMIC',
      }));
      if (
        !academic.length &&
        !existing.some(
          (i) => i.billingMonth === period && i.feeScope === 'ACADEMIC',
        )
      )
        continue;
      requireFee(
        !existing.some(
          (i) =>
            !i.billingMonth &&
            month(i.dueDate) === period &&
            i.items.some((x) =>
              academic.some(
                (h) => h.name.toLowerCase() === x.feeName.toLowerCase(),
              ),
            ),
        ),
        'An existing invoice already covers this component',
      );
      const x = await reprice(
        tx,
        key,
        period,
        actor,
        { academic },
        undefined,
        preview,
      );
      total += x.parts
        .filter((p) => p.scope === 'ACADEMIC')
        .reduce((n, p) => n + p.original - p.discount, 0);
    }
    if (!preview) await applyCredit(tx, key, actor);
    result.push({
      studentId: e.studentId,
      name: e.student.firstName + ' ' + e.student.lastName,
      total,
    });
  }
  if (!only && !preview) {
    const record = await tx.feePlan.create({
      data: {
        yearId: b.year,
        sectionId: b.sectionId,
        classId: b.classId,
        effective: b.effective,
        components: json(b.heads),
        actor,
      },
    });
    await audit(tx, actor, 'plan', record.id, { count: result.length });
  }
  return result;
}
export async function admitFees(
  tx: Tx,
  id: string,
  yearId: string,
  sectionId: string,
  actor: string,
) {
  await lock(tx);
  const section = await tx.section.findUniqueOrThrow({
    where: { id: sectionId },
  });
  const plans = await tx.feePlan.findMany({
    where: {
      yearId,
      classId: section.schoolClassId,
      OR: [{ sectionId }, { sectionId: null }],
    },
    orderBy: { createdAt: 'asc' },
  });
  for (const p of plans)
    await plan(
      tx,
      {
        year: yearId,
        classId: p.classId,
        sectionId,
        effective: p.effective,
        heads: p.components as unknown as Plan['heads'],
      },
      actor,
      false,
      id,
    );
}
export type Policy = {
  mode?: string;
  amount?: number;
  start?: string;
  end?: string;
};
export async function rideFees(
  tx: Tx,
  id: string,
  actor: string,
  from?: string,
  stop = false,
) {
  await lock(tx);
  const a = await tx.studentTransportAllocation.findUniqueOrThrow({
    where: { id },
    include: {
      route: { include: { vehicle: true } },
      pickupStop: true,
      academicYear: true,
    },
  });
  const months = calendar(a.academicYear);
  const policy = (a.feePolicy ?? {}) as Policy;
  const activeFrom = policy.start ?? month(a.startDate);
  const start = from && from > activeFrom ? from : activeFrom;
  requireFee(
    (!from || months.includes(from)) &&
      (!policy.end || months.includes(policy.end)),
    'Outside academic year',
  );
  const prices = await tx.ridePrice.findMany({
    where: { routeId: a.routeId },
    orderBy: [{ effective: 'desc' }, { createdAt: 'desc' }],
  });
  const key = { studentId: a.studentId, academicYearId: a.academicYearId };
  for (const period of months.filter((m) => m >= start)) {
    const map = prices.find((p) => p.effective <= period)?.rates as
      Record<string, number> | undefined;
    const base =
      (map?.[a.pickupStopId] ??
        map?.default ??
        (prices.length ? 0 : (a.pickupStop.monthlyFee ?? a.route.monthlyFee))) *
      100;
    const original = policy.mode === 'CUSTOM' ? (policy.amount ?? 0) : base;
    const concession =
      policy.mode === 'FREE'
        ? original
        : policy.mode === 'DISCOUNT'
          ? (policy.amount ?? 0)
          : 0;
    const remove = stop || (!!policy.end && period > policy.end);
    requireFee(
      remove || concession <= original,
      'Discount exceeds transport fee',
    );
    const ride = {
      id,
      routeId: a.routeId,
      bus: a.route.vehicle.busNumber ?? a.route.vehicle.registrationNumber,
      route: a.route.name,
      stop: a.pickupStop.name,
      concession,
    };
    await reprice(tx, key, period, actor, {
      ride,
      transport: remove
        ? []
        : [
            {
              scope: 'TRANSPORT',
              name: 'Transport Fee',
              original,
              discount: concession,
            },
          ],
    });
  }
  await applyCredit(tx, key, actor);
}
export async function payment(
  tx: Tx,
  b: Tender,
  actor: string,
  school: object,
  preview = false,
) {
  await lock(tx);
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify([
        actor,
        b.student,
        b.year,
        b.amount,
        b.method,
        b.scope,
        b.reference,
        b.date,
        b.months,
        b.note,
      ]),
    )
    .digest('hex');
  const prev = await tx.feeCollection.findUnique({
    where: { requestKey: b.key },
  });
  if (prev) {
    requireFee(prev.fingerprint === fingerprint, 'Payment key already used');
    return prev;
  }
  const e = await tx.studentEnrollment.findUniqueOrThrow({
    where: {
      studentId_academicYearId: {
        studentId: b.student,
        academicYearId: b.year,
      },
    },
    include: {
      section: { include: { schoolClass: true } },
      student: true,
      academicYear: true,
    },
  });
  const rows = await load(tx, b.student, b.year);
  requireFee(
    b.date <= currentDate() &&
      b.months.every((m) => calendar(e.academicYear).includes(m)),
    'Invalid date',
  );
  requireFee(
    rows.some((x) => b.scope === 'ALL' || x.scope === b.scope),
    'No eligible fees',
  );
  const { split, remaining } = distribute(rows, b.amount, b.scope, b.months);
  const allocated = split.filter((x) => x.applied);
  const periods = new Set(allocated.map((x) => x.period));
  const snapshot = {
    school,
    student: e.student.firstName + ' ' + e.student.lastName,
    admission: e.student.admissionNumber,
    roll: e.rollNumber,
    grade: e.section.schoolClass.name + '-' + e.section.name,
    year: e.academicYear.name,
    lines: split.filter((x) => periods.has(x.period)),
    remaining,
    advance: allocated.reduce(
      (n, x) => n + (x.period > b.date.slice(0, 7) ? x.applied : 0),
      0,
    ),
  };
  if (preview) return snapshot;
  requireFee(
    b.method === 'CASH' || b.reference?.trim(),
    'Transaction reference required',
  );
  if (b.reference?.trim())
    requireFee(
      !(await tx.feeCollection.count({
        where: { reference: b.reference.trim() },
      })),
      'Reference already processed',
    );
  const receivedAt = new Date(b.date + 'T12:00:00Z');
  const record = await tx.feeCollection.create({
    data: {
      studentId: b.student,
      yearId: b.year,
      amount: b.amount,
      scope: b.scope,
      available: remaining,
      reference: b.reference?.trim() || null,
      method: b.method,
      requestKey: b.key,
      fingerprint,
      actor,
      receivedAt,
      snapshot: json({ ...snapshot, note: b.note }),
    },
  });
  await book(tx, split, actor, record.id, b.method, receivedAt);
  await audit(tx, actor, 'payment', record.id, { amount: b.amount, remaining });
  const balance = split
    .filter((x) => periods.has(x.period))
    .reduce((n, x) => n + x.balance, 0);
  await notify(
    tx,
    b.student,
    record.id,
    'Received ₹' +
      decimal(b.amount) +
      '. Balance ₹' +
      decimal(balance) +
      '. Receipt #' +
      record.number,
    '₹' +
      decimal(b.amount) +
      ' प्राप्त। शेष ₹' +
      decimal(balance) +
      '। रसीद ' +
      record.number,
  );
  return record;
}

import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Prisma, SchoolPeriod, SchoolRoutine } from '@smart-school/database-clients/school';
export type Tx = Prisma.TransactionClient;
export const include = {
  routine: { include: { periods: true } },
  section: { include: { schoolClass: true } },
  entries: {
    include: {
      period: true,
      assignment: {
        include: {
          subject: true,
          staffMember: { select: { id: true, status: true, type: true, firstName: true, lastName: true } },
        },
      },
      substitutions: {
        where: { cancelledAt: null },
        include: { substituteTeacher: { select: { firstName: true, lastName: true } } },
      },
      exceptions: true,
    },
  },
} as const;
export type Plan = Prisma.SchoolTimetableGetPayload<{ include: typeof include }>;
type Item = Plan['entries'][number];
export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const plus = (d: Date, n: number) => new Date(+d + n * 86400000);
export const dow = (d: Date) => d.getUTCDay() || 7;
export const inside = (d: Date, r: { effectiveFrom: Date; effectiveTo: Date }) =>
  d >= r.effectiveFrom && d <= r.effectiveTo;
export const conflict = (msg: string): never => {
  throw new ConflictException(msg);
};
export function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new BadRequestException(msg);
}
type Time = { startTime: string; endTime: string };
export const overlaps = (a: Time, b: Time) => a.startTime < b.endTime && b.startTime < a.endTime;
export const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const clock = (tz: string) => {
  const now = new Date();
  return {
    date: new Intl.DateTimeFormat('sv-SE', { timeZone: tz }).format(now),
    time: new Intl.DateTimeFormat('en-GB', {
      timeZone: tz,
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  };
};
export const periodsFor = (r: Plan['routine'], day: number) => {
  const specific = r.periods.filter((p) => p.dayOfWeek === day);
  return (specific.length ? specific : r.periods.filter((p) => p.dayOfWeek === null)).sort(
    (a, b) => a.displayOrder - b.displayOrder,
  );
};
export function validatePeriods(r: SchoolRoutine, periods: SchoolPeriod[]) {
  for (const p of periods) {
    check(
      p.startTime >= r.startTime && p.endTime <= r.endTime && p.startTime < p.endTime,
      'Period outside routine hours',
    );
    check(!p.dayOfWeek || r.workingDays.includes(p.dayOfWeek), 'Invalid weekday');
  }
  for (const day of r.workingDays) {
    const slots = periodsFor({ ...r, periods }, day);
    slots.forEach((p, i) => {
      if (i && slots[i - 1].endTime > p.startTime) conflict('Periods overlap or are out of sequence');
    });
  }
}
const allows = (p: SchoolPeriod) => ['TEACHING', 'SPORTS', 'ACTIVITY', 'OTHER'].includes(p.type);
export function eligible(t: Plan, e: Item) {
  const a = e.assignment;
  check(
    t.routine.workingDays.includes(e.dayOfWeek) &&
      periodsFor(t.routine, e.dayOfWeek).some((p) => p.id === e.periodId) &&
      allows(e.period),
    'Invalid period for this weekday or routine',
  );
  check(
    t.sectionId === a.sectionId &&
      t.routine.academicYearId === a.academicYearId &&
      (t.status === 'PUBLISHED' || a.staffMember.status === 'ACTIVE') &&
      a.staffMember.type === 'TEACHING',
    'Ineligible teaching assignment',
  );
}
export function effective(e: Item, key: string) {
  const change = e.exceptions.find((x) => iso(x.date) === key);
  const sub = e.substitutions.find((x) => iso(x.date) === key);
  return {
    startTime: change?.startTime ?? e.period.startTime,
    endTime: change?.endTime ?? e.period.endTime,
    teacherId: sub?.substituteTeacherId ?? e.assignment.staffMemberId,
    cancelled: change?.type === 'CANCELLED' || change?.type === 'HALF_DAY',
    change,
    sub,
  };
}
export async function validate(tx: Tx, id: string, complete: boolean) {
  const t = await tx.schoolTimetable.findUniqueOrThrow({ where: { id }, include });
  check(
    t.routine.isActive && inside(t.effectiveFrom, t.routine) && inside(t.effectiveTo, t.routine),
    'Inactive routine or invalid dates',
  );
  validatePeriods(t.routine, t.routine.periods);
  if (complete) {
    check(t.entries.length, 'Empty timetable');
    for (const day of t.routine.workingDays) {
      const periods = periodsFor(t.routine, day);
      check(
        periods.length &&
          periods
            .filter((p) => p.type === 'TEACHING')
            .every((p) => t.entries.some((e) => e.dayOfWeek === day && e.periodId === p.id)),
        'Missing teaching periods',
      );
    }
  }
  const others = await tx.schoolTimetable.findMany({
    where: {
      id: { not: id },
      status: 'PUBLISHED',
      effectiveFrom: { lte: t.effectiveTo },
      effectiveTo: { gte: t.effectiveFrom },
    },
    include,
  });
  if (complete && others.some((o) => o.sectionId === t.sectionId))
    conflict('Published section version already covers these dates');
  for (const e of t.entries) {
    eligible(t, e);
    for (const o of [...others, t]) {
      if (o.id !== t.id && o.sectionId === t.sectionId) continue;
      const from = new Date(Math.max(+t.effectiveFrom, +o.effectiveFrom)),
        to = new Date(Math.min(+t.effectiveTo, +o.effectiveTo));
      if (plus(from, (e.dayOfWeek - dow(from) + 7) % 7) > to) continue;
      for (const f of o.entries) {
        if (e.id === f.id || e.dayOfWeek !== f.dayOfWeek) continue;
        const keys = new Set([
          '',
          ...[...e.substitutions, ...e.exceptions, ...f.substitutions, ...f.exceptions]
            .filter((x) => x.date >= from && x.date <= to)
            .map((x) => iso(x.date)),
        ]);
        for (const key of keys) {
          const a = effective(e, key),
            b = effective(f, key);
          if (a.cancelled || b.cancelled || !overlaps(a, b)) continue;
          if (t.sectionId === o.sectionId) conflict('Section overlap');
          if (a.teacherId === b.teacherId) conflict('Teacher overlap');
          if (e.room && e.room.trim().toLowerCase() === f.room?.trim().toLowerCase())
            conflict('Room overlap');
        }
      }
    }
  }
  return t;
}

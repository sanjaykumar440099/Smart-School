import {
  clock,
  dow,
  effective,
  include,
  inside,
  iso,
  minutes,
  overlaps,
  periodsFor,
  plus,
  type Plan,
  type Tx,
} from './schedule.engine.js';
import type { Availability } from './schedule.dto.js';
export async function loadWeek(tx: Tx, date?: string) {
  const tz = (await tx.schoolRoutine.findFirst({ select: { timezone: true } }))?.timezone ?? 'Asia/Kolkata';
  const now = clock(tz);
  const selected = new Date(date ?? now.date);
  const start = plus(selected, 1 - dow(selected)),
    end = plus(start, 6);
  const plans = await tx.schoolTimetable.findMany({
    where: { status: 'PUBLISHED', effectiveFrom: { lte: end }, effectiveTo: { gte: start } },
    include,
  });
  const holidays = await tx.schoolCalendarEvent.findMany({
    where: { status: 'SCHEDULED', eventType: 'HOLIDAY', startDate: { lte: end }, endDate: { gte: start } },
  });
  const exams = await tx.examSchedule.findMany({
    where: { examDate: { gte: start, lte: end }, examination: { status: { not: 'DRAFT' } } },
    include: { subject: true },
  });
  function day(d: Date, teacherId?: string, sectionId?: string) {
    const key = iso(d),
      weekday = dow(d);
    const closed = (s: string) =>
      holidays.some((h) => (!h.sectionId || h.sectionId === s) && h.startDate <= d && h.endDate >= d);
    const applicable = plans.filter(
      (t) =>
        inside(d, t) && t.routine.workingDays.includes(weekday) && (!sectionId || sectionId === t.sectionId),
    );
    const active = applicable.filter((t) => !closed(t.sectionId));
    const related = (t: Plan) =>
      !teacherId ||
      t.entries.some(
        (e) =>
          e.assignment.staffMemberId === teacherId ||
          e.substitutions.some((x) => x.substituteTeacherId === teacherId && iso(x.date) === key),
      );
    const state = (s: string, e: string) =>
      key < now.date || (key === now.date && e <= now.time)
        ? 'COMPLETED'
        : key === now.date && s <= now.time
          ? 'CURRENT'
          : 'UPCOMING';
    const lessons = active.flatMap((t) =>
      t.entries
        .filter((e) => e.dayOfWeek === weekday)
        .flatMap((e) => {
          const a = effective(e, key);
          if (teacherId && teacherId !== a.teacherId && teacherId !== e.assignment.staffMemberId) return [];
          const away = !!teacherId && teacherId !== a.teacherId;
          const staff = a.sub?.substituteTeacher ?? e.assignment.staffMember;
          const exam = exams.find(
            (x) =>
              x.sectionId === t.sectionId &&
              iso(x.examDate) === key &&
              x.startTime &&
              minutes(x.startTime) < minutes(a.endTime) &&
              minutes(x.startTime) + x.durationMinutes > minutes(a.startTime),
          );
          const cancelled = a.cancelled || away || (!!exam && a.change?.type !== 'EXAM');
          return [
            {
              entryId: e.id,
              academicYearId: t.routine.academicYearId,
              subjectId: e.assignment.subjectId,
              periodId: e.periodId,
              name: e.period.name,
              type: a.change?.type ?? e.period.type,
              room: e.room,
              remarks: e.remarks,
              startTime: a.startTime,
              endTime: a.endTime,
              className: t.section.schoolClass.name,
              section: t.section.name,
              sectionId: t.sectionId,
              subject: e.assignment.subject.name,
              teacherId: a.teacherId,
              teacher: staff.firstName + ' ' + staff.lastName,
              substitution: !!a.sub,
              exam: exam?.subject.name,
              reason: a.change?.reason,
              status: cancelled ? 'CANCELLED' : state(a.startTime, a.endTime),
            },
          ];
        }),
    );
    const teaching = lessons.filter((x) => x.status !== 'CANCELLED');
    const seen: { startTime: string; endTime: string }[] = [];
    const extras = active.filter(related).flatMap((t) =>
      periodsFor(t.routine, weekday).flatMap((p) => {
        if (seen.some((x) => overlaps(x, p)) || teaching.some((x) => overlaps(x, p))) return [];
        if (!teacherId && lessons.some((x) => x.periodId === p.id && x.status === 'CANCELLED')) return [];
        seen.push(p);
        const free = ['TEACHING', 'FREE_PERIOD'].includes(p.type);
        return [
          {
            name: free ? 'Free period' : p.name,
            type: free ? 'FREE_PERIOD' : p.type,
            startTime: p.startTime,
            endTime: p.endTime,
            status: state(p.startTime, p.endTime),
          },
        ];
      }),
    );
    const periods = [...lessons, ...extras].sort((a, b) => a.startTime.localeCompare(b.startTime));
    const holiday =
      holidays.some((h) => !h.sectionId && h.startDate <= d && d <= h.endDate) ||
      (applicable.some(related) && !active.some(related));
    return {
      date: key,
      timezone: tz,
      holiday,
      periods,
      current: periods.find((p) => p.status === 'CURRENT') ?? null,
      next:
        teaching
          .sort((a, b) => a.startTime.localeCompare(b.startTime))
          .find((p) => p.status === 'UPCOMING') ?? null,
      completed: teaching.filter((p) => p.status === 'COMPLETED'),
      upcoming: teaching.filter((p) => p.status === 'UPCOMING'),
      free: extras.filter((p) => p.type === 'FREE_PERIOD'),
      breaks: extras.filter((p) => p.type.includes('BREAK')),
      substitutions: lessons.filter((p) => p.substitution),
      teachingPeriods: teaching.length,
      teachingMinutes: teaching.reduce((n, p) => n + minutes(p.endTime) - minutes(p.startTime), 0),
    };
  }
  return { day, selected, start };
}
export async function readSchedule(
  tx: Tx,
  mode: string,
  teacherId?: string,
  date?: string,
  sectionId?: string,
) {
  const { day, selected, start } = await loadWeek(tx, date);
  const days = Array.from({ length: 7 }, (_, i) => day(plus(start, i), teacherId, sectionId));
  const today = days[dow(selected) - 1];
  const daily = days.map(({ date, teachingPeriods, teachingMinutes }) => ({
    date,
    teachingPeriods,
    teachingMinutes,
  }));
  const workload = {
    daily,
    weeklyMinutes: daily.reduce((n, d) => n + d.teachingMinutes, 0),
    weeklyPeriods: daily.reduce((n, d) => n + d.teachingPeriods, 0),
  };
  switch (mode) {
    case 'weekly':
      return { days, workload };
    case 'workload':
      return workload;
    case 'next-period':
      return { next: today.next };
    case 'substitutions':
      return days.flatMap((d) => d.substitutions.map((s) => ({ ...s, date: d.date })));
    default:
      return today;
  }
}
export async function available(tx: Tx, q: Availability) {
  const d = new Date(q.date);
  const { day } = await loadWeek(tx, q.date);
  const staff = await tx.staffMember.findMany({
    where: {
      status: 'ACTIVE',
      type: 'TEACHING',
      assignments: {
        some: {
          sectionId: q.sectionId,
          subjectId: q.subjectId,
          academicYear: { startDate: { lte: d }, endDate: { gte: d } },
        },
      },
      attendance: { none: { attendanceDate: d, status: { in: ['ABSENT', 'EXCUSED'] } } },
    },
    select: { id: true, firstName: true, lastName: true },
  });
  if (day(d, undefined, q.sectionId).holiday) return [];
  return staff.filter(
    (s) => !day(d, s.id).periods.some((p) => 'entryId' in p && p.status !== 'CANCELLED' && overlaps(q, p)),
  );
}

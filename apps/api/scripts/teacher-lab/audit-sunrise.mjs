import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { tenant, db, schoolId, id, marker, dayKey, iso, range, host } from './context.mjs';
import { academicYearId } from './fixtures.mjs';
assert.equal(marker, 'sunrise-timetable-v1');
const s = await tenant();
const year = await s.academicYear.findUniqueOrThrow({ where: { id: academicYearId, isCurrent: true } });
const plans = await s.schoolTimetable.findMany({
  where: { status: 'PUBLISHED' },
  include: { section: { include: { schoolClass: true } } },
});
const periods = await s.schoolPeriod.findMany({ orderBy: { displayOrder: 'asc' } });
const entries = await s.schoolTimetableEntry.findMany({
  where: { timetable: { status: 'PUBLISHED' } },
  include: { assignment: { include: { subject: true } }, period: true, timetable: true },
});
const covers = await s.schoolTimetableSubstitution.findMany();
const changes = await s.schoolTimetableException.findMany();
const events = await s.schoolCalendarEvent.findMany();
const leave = await s.staffLeaveRequest.findMany({ where: { status: 'APPROVED' } });
const homes = await s.sectionHomeroom.findMany({ where: { academicYearId } });
const maps = await s.staffSubjectAssignment.findMany({ where: { academicYearId } });
const faculty = await s.staffMember.findMany({ where: { type: 'TEACHING', status: 'ACTIVE' } });
const members = await db.schoolMembership.findMany({
  where: { schoolId, roleId: id('TEACHER'), status: 'ACTIVE', platformUser: { isActive: true } },
  include: { platformUser: { select: { email: true } } },
});
const rahul = id('staff0');
assert.equal(new Set(homes.map((h) => h.staffMemberId)).size, 20);
assert.equal(homes.find((h) => h.sectionId === id('section14')).staffMemberId, rahul);
assert.equal(new Set(maps.filter((a) => a.staffMemberId === rahul).map((a) => a.sectionId)).size, 6);
for (const t of faculty) {
  assert(members.some((m) => m.platformUser.email === t.email));
  const classes = entries.filter((e) => e.assignment.staffMemberId === t.id);
  assert(classes.length && classes.length <= 34);
}
const table = [],
  check = (name, actual, min, max = min) => {
    assert(actual >= min && actual <= max, name + ' ' + actual);
    table.push('| ' + name + ' | ' + min + (min === max ? '' : '+') + ' | ' + actual + ' | Pass |');
  };
check('Sunrise school', await db.school.count({ where: { id: schoolId, status: 'ACTIVE' } }), 1);
for (const [name, model, n] of [
  ['Classes', 'schoolClass', 10],
  ['Sections', 'section', 20],
  ['Students', 'student', 400],
  ['Subjects', 'subject', 14],
  ['Homerooms', 'sectionHomeroom', 20],
  ['Routine periods including breaks', 'schoolPeriod', 18],
  ['Exam schedules', 'examSchedule', 20],
])
  check(name, await s[model].count(), n);
check('Active teachers', faculty.length, 35, Infinity);
check('Teacher accounts', members.length, faculty.length);
check('Published timetables', plans.length, 20);
check('Weekly teaching entries', entries.length, 900);
check('Drafts', await s.schoolTimetable.count({ where: { status: 'DRAFT' } }), 5);
check('Archives', await s.schoolTimetable.count({ where: { status: 'ARCHIVED' } }), 1);
check('Substitutions including cancellations', covers.length, 10, Infinity);
check('Cancelled substitutions', covers.filter((c) => c.cancelledAt).length, 1);
check('Approved leave applications', leave.length, 10);
check('Holidays', events.filter((e) => e.eventType === 'HOLIDAY').length, 10);
check('Activities', events.filter((e) => e.eventType === 'SCHOOL_EVENT').length, 5);
for (const type of ['CANCELLED', 'RESCHEDULED', 'HALF_DAY'])
  check(type + ' lessons', changes.filter((c) => c.type === type).length, type === 'HALF_DAY' ? 120 : 5);
check(
  'In-app notifications',
  await s.schoolNotification.count({ where: { dedupeKey: { startsWith: 'sunrise-' } } }),
  1,
  Infinity,
);
assert.equal(new Set(plans.map((p) => p.sectionId)).size, 20);
const days = [1, 2, 3, 4, 5, 6];
const failures = {
  'Teacher conflicts': 0,
  'Classroom conflicts': 0,
  'Duplicate entries': 0,
  'Unassigned regular slots': 0,
  'Substitution conflicts': 0,
};
for (const d of days) {
  const ps = periods.filter((p) => p.dayOfWeek === (d === 6 ? 6 : null));
  assert(ps.every((p, i) => p.startTime < p.endTime && (!i || ps[i - 1].endTime <= p.startTime)));
  for (const plan of plans) {
    assert(+plan.effectiveFrom === +year.startDate && +plan.effectiveTo === +year.endDate);
    for (const p of ps.filter((p) => p.type === 'TEACHING')) {
      const slots = entries.filter(
        (e) => e.timetableId === plan.id && e.dayOfWeek === d && e.periodId === p.id,
      );
      if (!slots.length) {
        failures['Unassigned regular slots']++;
        continue;
      }
      failures['Duplicate entries'] += slots.length - 1;
      const e = slots[0];
      assert(
        e.assignment.academicYearId === academicYearId &&
          e.assignment.sectionId === plan.sectionId &&
          homes.some((h) => h.sectionId === plan.sectionId && h.room === e.room),
      );
    }
  }
}
const intersects = (a, b) => a.startTime < b.endTime && b.startTime < a.endTime;
const dated = [...covers, ...changes, ...leave, ...events].map((x) => x.date ?? x.fromDate ?? x.startDate);
assert(dated.every((d) => d >= year.startDate && d <= year.endDate && d.getUTCDay()));
for (const x of [...covers, ...changes])
  assert(entries.some((e) => e.id === x.entryId && e.dayOfWeek === x.date.getUTCDay()));
let checked = 0;
function audit(d, key) {
  const booked = new Map();
  for (const e of entries.filter((e) => e.dayOfWeek === d)) {
    const c = changes.find((x) => x.entryId === e.id && iso(x.date) === key);
    const sub = covers.find((x) => x.entryId === e.id && !x.cancelledAt && iso(x.date) === key);
    if (['CANCELLED', 'HALF_DAY'].includes(c?.type)) {
      assert(!sub);
      continue;
    }
    const p = c ?? e.period,
      a = e.assignment,
      t = sub?.substituteTeacherId ?? a.staffMemberId;
    assert(p.startTime >= e.period.startTime && p.endTime <= e.period.endTime && p.startTime < p.endTime);
    assert(!leave.some((l) => iso(l.fromDate) === key && l.staffMemberId === t));
    assert(
      maps.some((m) => m.staffMemberId === t && m.sectionId === a.sectionId && m.subjectId === a.subjectId),
    );
    for (const res of [t, e.room, a.sectionId]) {
      const prev = booked.get(res) ?? [];
      for (const other of prev.filter((x) => intersects(x, p))) {
        if (res === t) failures['Teacher conflicts']++;
        else if (res === e.room) failures['Classroom conflicts']++;
        else failures['Duplicate entries']++;
        if (sub || other.sub) failures['Substitution conflicts']++;
      }
      prev.push({ startTime: p.startTime, endTime: p.endTime, sub: !!sub });
      booked.set(res, prev);
      if (res === t) assert(prev.length <= 7);
    }
    checked++;
  }
}
for (const d of days) audit(d, null);
for (let date = year.startDate; date <= year.endDate; date = new Date(+date + 86400000)) {
  if (
    !date.getUTCDay() ||
    events.some((e) => e.eventType === 'HOLIDAY' && e.startDate <= date && date <= e.endDate)
  )
    continue;
  audit(date.getUTCDay(), iso(date));
}
for (const [name, count] of Object.entries(failures)) check(name, count, 0);
const schedule = (teacher) => [
  '| Period | Mon | Tue | Wed | Thu | Fri | Sat |',
  '|---|---|---|---|---|---|---|',
  ...range(
    8,
    (i) =>
      '| P' +
      (i + 1) +
      ' | ' +
      days
        .map((d) => {
          const e = entries.find(
            (e) =>
              e.dayOfWeek === d &&
              e.period.name === 'Period ' + (i + 1) &&
              (teacher ? e.assignment.staffMemberId === rahul : e.assignment.sectionId === id('section14')),
          );
          if (!e) return d === 6 && i >= 5 ? 'Closed' : 'Free';
          return (teacher ? e.timetable.name + ' · ' : '') + e.assignment.subject.name;
        })
        .join(' | ') +
      ' |',
  ),
];
const text = [
  '# Sunrise Public School · ' + dayKey,
  '',
  year.name + ' · Asia/Kolkata · ' + host,
  '',
  '| Entity | Expected | Actual | Result |',
  '|---|---:|---:|---|',
  ...table,
  '',
  'Checked ' +
    checked +
    ' lesson occurrences across the template week and academic calendar, including dated substitutions, leave, closures and time changes. The two grids show the regular week before exceptions.',
  '',
  '## Class 8-A',
  ...schedule(false),
  '',
  '## Rahul Sharma · TCH001',
  ...schedule(true),
  '',
  '[Swagger verification](SUNRISE_API.md) · [Browser captures](sunrise-screens/)',
  '',
].join('\n');
writeFileSync('../../docs/SUNRISE_TIMETABLE.md', text);
console.log(text);
await Promise.all([s.$disconnect(), db.$disconnect()]);

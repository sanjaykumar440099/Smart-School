import { tenant, db, id, host, schoolId, date, dayKey, iso } from './context.mjs';
import { academicYearId } from './fixtures.mjs';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const sunrise = host === 'sunrise-public-school.localhost';
const school = await tenant(),
  base = 'http://127.0.0.1:3000',
  root = '/api/v1/school/schedule/',
  mobile = '/api/v1/school/teacher/timetable';
const swagger = (await (await fetch(base + '/api/docs/openapi.json')).json()).paths;
const tests = new Map();
let admin, teacher;
async function api(path, body, status = 200, method = body ? 'POST' : 'GET', token = admin, domain = host) {
  const url = path.startsWith('/') ? path : root + path;
  const response = await fetch(base + url, {
    method,
    headers: {
      Origin: 'http://' + domain + ':8100',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
    redirect: 'error',
  });
  const data = await response.json();
  console.log(method, path.split('?')[0], response.status);
  if (response.status !== status)
    throw Error('Expected ' + status + ' ' + JSON.stringify(data.message ?? data.code).slice(0, 180));
  const match = Object.keys(swagger).find(
    (key) =>
      new RegExp('^' + key.replace(/\{[^}]+\}/g, '[^/]+') + '$').test(url.split('?')[0]) &&
      swagger[key][method.toLowerCase()],
  );
  assert(match);
  tests.set(
    method + ' ' + match + (status >= 400 ? status : ''),
    '| ' +
      match +
      ' | ' +
      method +
      ' | ' +
      status +
      ' | ' +
      (status >= 400 ? 'Denied as expected' : 'Passed') +
      ' |',
  );
  return data;
}
const auth = '/api/v1/auth/school/';
assert.equal((await api('/api/v1/public/tenant-config')).tenant.id, schoolId);
const a = await api(auth + 'login', {
  email: sunrise ? 'admin@sunrise.example.test' : 'schedule-admin@example.test',
  password: process.env.TIMETABLE_ADMIN_PASSWORD,
});
admin = a.accessToken;
const t = await api(auth + 'login', {
  email: 'teacher@example.com',
  password: process.env.TEACHER_LAB_PASSWORD,
});
teacher = t.accessToken;
const get = (p, status = 200) => api(mobile + p, undefined, status, 'GET', teacher);
const post = (p, b, s = 201) => api(p, b, s);
const put = (p, b, s = 200) => api(p, b, s, 'PUT');
const del = (p) => api(p, undefined, 200, 'DELETE');
const year = await school.academicYear.findUniqueOrThrow({ where: { id: academicYearId } });
const span = {
  name: 'Validation ' + randomUUID().slice(0, 8),
  effectiveFrom: iso(year.startDate),
  effectiveTo: iso(year.endDate),
};
const sectionId = randomUUID(),
  teacherId = id('staff0'),
  subjectId = id('subject0');
const r = {
  ...span,
  academicYearId,
  workingDays: [1],
  startTime: '08:00',
  endTime: '18:00',
  timezone: 'Asia/Kolkata',
};
const temp = [],
  routineIds = [];
try {
  await api('routines', undefined, 403, 'GET', teacher);
  await api(mobile, undefined, 403);
  await api(mobile, undefined, 401, 'GET', teacher, 'green-valley-school.localhost');
  await api('routines');
  await api('timetables');
  await post('routines', { ...r, endTime: '07:00' }, 400);
  const routine = await post('routines', r);
  routineIds.push(routine.id);
  const route = 'routines/' + routine.id;
  await api(route);
  await put(route, r);
  const p = { name: 'Test', displayOrder: 1, startTime: '08:30', endTime: '08:50', type: 'TEACHING' };
  const period = await post(route + '/periods', p);
  await post(route + '/periods', { ...p, displayOrder: 2 }, 409);
  const spare = await post(route + '/periods', {
    ...p,
    displayOrder: 2,
    startTime: '15:00',
    endTime: '15:10',
    type: 'SHORT_BREAK',
  });
  await del('periods/' + spare.id);
  await api(route + '/periods');
  await school.section.create({ data: { id: sectionId, schoolClassId: id('class0'), name: span.name } });
  const assignments = await school.staffSubjectAssignment.createManyAndReturn({
    data: [teacherId, id('staff9'), id('staff1')].map((staffMemberId) => ({
      staffMemberId,
      academicYearId,
      sectionId,
      subjectId,
    })),
  });
  const map = (staff) => assignments.find((a) => a.staffMemberId === staff).id;
  const b = { ...span, routineId: routine.id, sectionId };
  const table = await post('timetables', b);
  temp.push(table.id);
  const path = 'timetables/' + table.id;
  await api(path);
  await put(path, b);
  const slot = { periodId: period.id, dayOfWeek: 1, assignmentId: map(teacherId), room: 'Validation hall' };
  await post(path + '/entries', slot, 409);
  await post(
    path + '/entries',
    { ...slot, assignmentId: sunrise ? id('map10-0-0') : id('mapping10-0') },
    400,
  );
  await post(path + '/entries', { ...slot, assignmentId: map(id('staff9')), room: 'Room 101' }, 409);
  await post(path + '/entries', { ...slot, dayOfWeek: 7 }, 400);
  await del(path);
  await put('periods/' + period.id, { ...p, startTime: '15:10', endTime: '15:50' });
  const plan = await post('timetables', b);
  temp.push(plan.id);
  const q = 'timetables/' + plan.id;
  const concurrent = await Promise.all(
    [1, 2].map(() =>
      fetch(base + root + q + '/entries', {
        method: 'POST',
        headers: {
          Origin: 'http://' + host + ':8100',
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + admin,
        },
        body: JSON.stringify(slot),
      }),
    ),
  );
  assert.deepEqual(concurrent.map((r) => r.status).sort(), [201, 409]);
  const winner = await concurrent.find((r) => r.status === 201).json();
  await del('entries/' + winner.id);
  const e = await post(q + '/entries', slot);
  await post(q + '/entries', slot, 409);
  await put('entries/' + e.id, { ...slot, remarks: 'Lab' });
  await del('entries/' + e.id);
  await post(q + '/bulk-assign', { entries: [slot, slot] }, 409);
  assert.equal((await api(q + '/entries')).length, 0);
  await post(q + '/bulk-assign', { entries: [slot] });
  const [entry] = await api(q + '/entries');
  await post(q + '/validate', {});
  await post(q + '/publish', {});
  await put(q, b, 409);
  await put(route, r, 409);
  const copy = await post(q + '/duplicate', {});
  temp.push(copy.id);
  await post('timetables/' + copy.id + '/publish', {}, 409);
  await del('timetables/' + copy.id);
  let n = 1;
  while (
    date(n).getUTCDay() !== 1 ||
    (await school.schoolCalendarEvent.count({ where: { eventType: 'HOLIDAY', startDate: date(n) } }))
  )
    n++;
  const key = iso(date(n));
  const cover = { entryId: entry.id, date: key, substituteTeacherId: id('staff9'), reason: 'Training' };
  const params = new URLSearchParams({
    date: key,
    sectionId,
    subjectId,
    startTime: '15:10',
    endTime: '15:50',
  });
  assert((await api('teachers/available?' + params)).some((x) => x.id === id('staff9')));
  const sub = await post('substitutions', cover);
  await put('substitutions/' + sub.id, cover);
  await api('substitutions');
  assert(
    (await get('?date=' + key)).substitutions.some((x) => x.entryId === entry.id && x.status === 'CANCELLED'),
  );
  await del('substitutions/' + sub.id);
  const change = { entryId: entry.id, date: key, type: 'CANCELLED', reason: 'Test closure' };
  const changeId = (await post('exceptions', change)).id;
  await api('exceptions');
  assert((await get('?date=' + key)).periods.some((x) => x.entryId === entry.id && x.status === 'CANCELLED'));
  await put('exceptions/' + changeId, {
    ...change,
    type: 'RESCHEDULED',
    startTime: '16:00',
    endTime: '16:30',
  });
  assert((await get('?date=' + key)).periods.some((x) => x.entryId === entry.id && x.startTime === '16:00'));
  await del('exceptions/' + changeId);
  await post(q + '/archive', {});
  const busy = sunrise
    ? (
        await school.schoolTimetableEntry.findUniqueOrThrow({
          where: { id: id('tt-entry-14-1-0') },
          include: { assignment: true },
        })
      ).assignment.staffMemberId
    : id('tt-teacher5');
  const testEntry = id('tt-entry-10-1-0');
  const original = await school.schoolTimetableEntry.findUniqueOrThrow({
    where: { id: testEntry },
    include: { assignment: true },
  });
  const scope = {
    sectionId: id('section10'),
    academicYearId,
    staffMemberId: busy,
    subjectId: original.assignment.subjectId,
  };
  const mappingId = randomUUID();
  try {
    if (!(await school.staffSubjectAssignment.findFirst({ where: scope })))
      await school.staffSubjectAssignment.create({
        data: {
          id: mappingId,
          academicYearId,
          sectionId: id('section10'),
          subjectId: original.assignment.subjectId,
          staffMemberId: busy,
        },
      });
    await post(
      'substitutions',
      { entryId: testEntry, date: key, substituteTeacherId: busy, reason: 'Double booking check' },
      409,
    );
  } finally {
    await school.staffSubjectAssignment.deleteMany({ where: { id: mappingId } });
  }
  await api('classes/' + id('class7') + '/sections/' + id('section14') + '/timetable');
  await api('teachers/' + teacherId + '/timetable');
  await api('teachers/' + teacherId + '/workload');
  const today = await get('/today'),
    week = await get('/weekly'),
    work = await get('/workload');
  assert.equal(week.days.length, 7);
  assert.equal(
    work.weeklyMinutes,
    week.days.reduce((n, x) => n + x.teachingMinutes, 0),
  );
  assert.deepEqual((await get('/next-period')).next, today.next);
  if (sunrise) {
    assert.equal(today.date, dayKey);
    assert.deepEqual(today.current, today.periods.find((p) => p.status === 'CURRENT') ?? null);
    assert(week.days.some((x) => x.free.length) && week.days.some((x) => x.breaks.length));
    const incoming = await school.schoolTimetableSubstitution.findFirstOrThrow({
      where: { substituteTeacherId: teacherId, cancelledAt: null },
    });
    assert(
      (await get('?date=' + iso(incoming.date))).substitutions.some((p) => p.entryId === incoming.entryId),
    );
    const cancelled = await school.schoolTimetableException.findFirstOrThrow({
      where: { type: 'CANCELLED', entry: { assignment: { staffMemberId: teacherId } } },
    });
    assert(
      (await get('?date=' + iso(cancelled.date))).periods.some(
        (p) => p.entryId === cancelled.entryId && p.status === 'CANCELLED',
      ),
    );
  }
  await get('/substitutions');
  const h = await school.schoolCalendarEvent.findFirstOrThrow({
    where: { eventType: 'HOLIDAY', startDate: { gte: year.startDate, lte: year.endDate } },
  });
  const closed = await get('?date=' + iso(h.startDate));
  assert(closed.holiday && closed.teachingMinutes === 0);
  const catalog = await api('catalog');
  assert(catalog.sections.some((s) => s.id === id('section14')));
  const bundle = { ...r, name: span.name + ' spare', periods: [p] };
  const unused = await post('routine-bundle', bundle);
  await post('routine-bundle', { ...bundle, id: unused.id, periods: [p, { ...p, displayOrder: 2 }] }, 409);
  assert.equal(await school.schoolPeriod.count({ where: { routineId: unused.id } }), 1);
  routineIds.push(unused.id);
  await del('routines/' + unused.id);
  for (const [path, ops] of Object.entries(swagger))
    if (path.startsWith(mobile) || path.startsWith(root))
      for (const method of Object.keys(ops)) assert(tests.has(method.toUpperCase() + ' ' + path), path);
  const sample = {
    date: today.date,
    minutes: today.teachingMinutes,
    period: today.periods.find((x) => x.entryId),
    workload: work,
  };
  writeFileSync(
    new URL(
      sunrise ? '../../../../docs/SUNRISE_API.md' : '../../../../docs/TIMETABLE_TESTS.md',
      import.meta.url,
    ),
    [
      '# Timetable API verification · ' + dayKey,
      '',
      '| API endpoint | Method | HTTP status | Result |',
      '|---|---|---|---|',
      ...tests.values(),
      '',
      'Concurrent identical assignments returned 201 and 409. A conflicting substitute, teacher, room, period and published version each returned 409. Holiday teaching minutes were zero. Temporary records were scoped to the local lab.',
      '',
      '## Teacher schedule response excerpts',
      '',
      '~~~json',
      JSON.stringify(sample, null, 2),
      '~~~',
      '',
    ].join('\n'),
  );
  console.log('PASS', today.teachingPeriods, work.weeklyPeriods);
} finally {
  await school.$transaction(async (tx) => {
    const filter = { entry: { timetableId: { in: temp } } };
    await tx.schoolTimetableException.deleteMany({ where: filter });
    await tx.schoolTimetableSubstitution.deleteMany({ where: filter });
    await tx.schoolTimetable.deleteMany({ where: { sectionId, id: { in: temp } } });
    await tx.staffSubjectAssignment.deleteMany({ where: { sectionId } });
    await tx.section.deleteMany({ where: { id: sectionId } });
    await tx.schoolRoutine.deleteMany({ where: { id: { in: routineIds } } });
  });
  for (const session of [a, t]) await api(auth + 'logout', { refreshToken: session.refreshToken });
  await school.$disconnect();
  await db.$disconnect();
}

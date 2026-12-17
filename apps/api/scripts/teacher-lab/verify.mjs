import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { tenant, db, schoolId, marker, host, id, date, iso, dayKey } from './context.mjs';
import { fixtures, names, uid, history, working } from './fixtures.mjs';
const state = JSON.parse(readFileSync(homedir() + '/.' + marker + '.json', 'utf8'));
assert.equal(state.schoolId, schoolId);
assert.equal(state.day, dayKey, 'Seed first');
const school = await tenant(),
  data = fixtures();
const base = 'http://127.0.0.1:3000',
  prefix = '/api/v1/school/teacher/',
  auth = '/api/v1/auth/school/';
const paths = (await (await fetch(base + '/api/docs/openapi.json')).json()).paths;
const tests = new Map(),
  counts = [];
async function call(path, token, body, method = body ? 'POST' : 'GET', expected, domain = host, retries = 1) {
  const url = path.startsWith('/') ? path : prefix + path;
  const res = await fetch(base + url, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      Origin: 'http://' + domain + ':8100',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: JSON.stringify(body),
  });
  if (res.status === 429 && retries) {
    const seconds = Number(res.headers.get('retry-after')) || 60;
    console.log('Waiting for local API limit', seconds);
    await new Promise((resolve) => setTimeout(resolve, (Math.min(seconds, 60) + 1) * 1000));
    return call(path, token, body, method, expected, domain, retries - 1);
  }
  const out = await res.json().catch(() => null);
  console.log(method, path.split('?')[0], res.status);
  if (expected ? res.status !== expected : !res.ok)
    throw Error(JSON.stringify(out?.message ?? out?.code ?? res.status).slice(0, 250));
  const key = url
    .split('?')[0]
    .replace(
      /(homework|exams)\/[a-f0-9-]{36}/g,
      (_, k) => k + (k === 'homework' ? '/{taskId}' : '/{scheduleId}'),
    );
  tests.set(
    method + key + (expected ?? ''),
    '| ' +
      key +
      ' | ' +
      method +
      ' | ' +
      res.status +
      ' | ' +
      (expected ? 'Denied as expected' : 'Passed') +
      ' |',
  );
  return out;
}
const login = (i, password = i ? state.secondary : process.env.TEACHER_LAB_PASSWORD) =>
  call(auth + 'login', null, { email: names[i].email, password });
const logout = (s) => call(auth + 'logout', null, { refreshToken: s.refreshToken });
const admin = await login(0);
const { user } = await call(auth + 'session', admin.accessToken, {});
assert.equal(user.schoolId, schoolId);
assert.equal(user.id, uid(0));
const session = await call(auth + 'refresh', null, { refreshToken: admin.refreshToken });
const token = session.accessToken;
const { assignments } = await call('overview', token);
assert.equal(assignments.length, 10);
assert.deepEqual(new Set(assignments.map((a) => a.subject.name)), new Set(['Mathematics', 'Science']));
const sections = new Map(assignments.map((a) => [a.sectionId, a]));
assert.equal(sections.size, 5);
const roster = (a, d = dayKey) =>
  'attendance/roster?' +
  new URLSearchParams({ academicYearId: a.academicYearId, sectionId: a.sectionId, date: d });
const students = new Set();
let done = 0,
  pending;
for (const a of sections.values()) {
  const rows = (await call(roster(a), token)).students;
  assert.equal(rows.length, 20);
  rows.forEach((s) => students.add(s.id));
  if (rows.every((s) => s.status)) done++;
  else if (rows.every((s) => !s.status)) pending = { a, studentId: rows[0].id };
}
assert.equal(students.size, 100);
assert.equal(done, working(date(0)) ? 4 : 0);
const { a, studentId } = pending;
const { academicYearId, sectionId, subjectId } = a;
assert((await call(roster(a, iso(history[0])), token)).students.every((s) => s.status));
const { tasks } = await call('homework', token);
assert.equal(tasks.length, 20);
const { schedules } = await call('exams', token);
assert.equal(schedules.length, 30);
const bulletin = await call('bulletin', token);
assert.deepEqual(
  [bulletin.notifications.length, bulletin.announcements.length, bulletin.events.length],
  [10, 10, 6],
);
assert.equal(bulletin.notifications.filter((n) => !n.readAt).length, 5);
assert.equal((await call('materials', token)).length, 10);
await call('overview', null, undefined, 'GET', 401);
await call('overview', token, undefined, 'GET', 401, 'green-valley-school.localhost');
const other = await login(1);
const foreign = (await call('overview', other.accessToken)).assignments.find(
  (x) => !sections.has(x.sectionId),
);
await call(roster(foreign), token, undefined, 'GET', 404);
await logout(other);
{
  let offset = 0;
  if (!working(date(0))) {
    offset = -50;
    while (!working(date(offset))) offset--;
  }
  const where = { studentId, attendanceDate: date(offset) };
  assert.equal(await school.studentAttendance.count({ where }), 0);
  try {
    for (const status of ['PRESENT', 'ABSENT']) {
      await call('attendance', token, {
        academicYearId,
        sectionId,
        date: iso(date(offset)),
        records: [{ studentId, status }],
      });
      assert.equal((await school.studentAttendance.findFirstOrThrow({ where })).status, status);
    }
  } finally {
    await school.studentAttendance.deleteMany({ where: { ...where, markedBy: uid(0), sectionId } });
  }
}
const draft = {
  academicYearId,
  sectionId,
  subjectId,
  title: 'Lab practice exercise',
  instructions: 'Explain your method with examples.',
  dueDate: iso(date(3)),
  type: 'ASSIGNMENT',
  maximumScore: 20,
};
for (const publish of [false, true]) {
  const task = await call('homework', token, draft);
  assert(task.id);
  const path = 'homework/' + task.id;
  try {
    if (!publish) {
      await call(path, token, { ...draft, title: 'Updated lab practice' }, 'PUT');
      assert.equal(
        (await school.learningTask.findUniqueOrThrow({ where: { id: task.id } })).title,
        'Updated lab practice',
      );
      await call(path, token, undefined, 'DELETE');
      assert.equal(await school.learningTask.count({ where: { id: task.id } }), 0);
    } else {
      await call(path + '/publish', token, {});
      const sub = path + '/submissions';
      assert.equal((await call(sub, token)).students.length, 20);
      await call(
        sub,
        token,
        { records: [{ studentId, status: 'SUBMITTED', score: 16, feedback: 'Well explained.' }] },
        'PUT',
      );
      assert.equal(
        Number(
          (await school.learningSubmission.findFirstOrThrow({ where: { taskId: task.id, studentId } })).score,
        ),
        16,
      );
    }
  } finally {
    await school.learningTask.deleteMany({ where: { id: task.id, assignedBy: uid(0) } });
  }
}
const scheduleId = schedules.find((s) => s.examination.status === 'MARKS_ENTRY').id;
const path = 'exams/' + scheduleId + '/marks';
const rosterMarks = (await call(path, token)).students;
assert.equal(rosterMarks.length, 20);
const where = { scheduleId, studentId: rosterMarks.find((s) => s.marks === null).id };
assert.equal(await school.examinationMark.count({ where }), 0);
try {
  for (const marks of [76, 82]) {
    await call(path, token, { records: [{ studentId: where.studentId, status: 'SCORED', marks }] });
    assert.equal(Number((await school.examinationMark.findFirstOrThrow({ where })).marks), marks);
  }
} finally {
  await school.examinationMark.deleteMany({ where: { ...where, enteredBy: uid(0) } });
}
await logout(session);
const empty = await login(9);
assert.equal((await call('overview', empty.accessToken)).assignments.length, 0);
const profile = await school.schoolUserProfile.findUniqueOrThrow({ where: { platformUserId: uid(9) } });
assert.equal(profile.displayName, 'Leena Kapoor');
try {
  const changed = await call('profile', empty.accessToken, { displayName: 'Leena Test' }, 'PUT');
  assert.equal(changed.displayName, 'Leena Test');
} finally {
  await school.schoolUserProfile.updateMany({
    where: { id: profile.id, displayName: 'Leena Test' },
    data: { displayName: profile.displayName, updatedAt: profile.updatedAt },
  });
}
const change = (s, currentPassword, newPassword, expected) =>
  call(auth + 'change-password', s.accessToken, { currentPassword, newPassword }, 'POST', expected);
await change(empty, state.secondary, '1234567', 400);
const temp = randomBytes(24).toString('hex');
const before = await db.platformUser.findUniqueOrThrow({ where: { id: uid(9) } });
assert.equal(before.email, names[9].email);
await change(empty, state.secondary, temp);
try {
  await call(auth + 'refresh', null, { refreshToken: empty.refreshToken }, 'POST', 401);
  const next = await login(9, temp);
  await change(next, temp, state.secondary);
} finally {
  const current = await db.platformUser.findUniqueOrThrow({ where: { id: uid(9) } });
  if (await (await import('argon2')).verify(current.passwordHash, temp))
    await db.platformUser.updateMany({
      where: { id: uid(9), passwordHash: current.passwordHash },
      data: { passwordHash: before.passwordHash },
    });
}
for (const [path, ops] of Object.entries(paths))
  if ((path.startsWith(prefix) && !path.startsWith(prefix + 'timetable')) || path.startsWith(auth))
    for (const op of Object.keys(ops))
      if (['get', 'put', 'post', 'delete', 'patch'].includes(op))
        assert(tests.has(op.toUpperCase() + path), path);

function record(model, n, expected) {
  assert.equal(n, expected, model);
  counts.push('| ' + model[0].toUpperCase() + model.slice(1) + ' | ' + n + ' | Prisma count | Passed |');
}
const scheduled = !!(await school.schoolRoutine.findUnique({ where: { id: id('tt-routine') } }));
for (const [model, expected] of Object.entries({
  school: 1,
  schoolDomain: 1,
  schoolBranding: 1,
  schoolModule: 8,
  schoolRole: scheduled ? 3 : 2,
  rolePermission: scheduled ? 6 : 5,
  provisioningJob: 1,
  platformUser: scheduled ? 31 : 30,
  schoolMembership: scheduled ? 31 : 30,
})) {
  const filter =
    model === 'school'
      ? { id: schoolId }
      : model === 'platformUser'
        ? { memberships: { some: { schoolId } } }
        : model === 'rolePermission'
          ? { role: { schoolId } }
          : { schoolId };
  record(model, await db[model].count({ where: filter }), expected);
}
record('schoolDatabaseMetadata', await school.schoolDatabaseMetadata.count({ where: { schoolId } }), 1);
for (const [model, rows] of Object.entries(data)) {
  const n = await school[model].count();
  if (['studentAttendance', 'staffAttendance'].includes(model)) {
    assert(n >= rows.length);
    const inWindow = await school[model].count({ where: { attendanceDate: { in: [...history, date(0)] } } });
    assert.equal(inWindow, rows.length);
    record(model, n, n);
  } else if (scheduled && ['staffMember', 'staffSubjectAssignment'].includes(model)) {
    assert.equal(
      await school[model].count({ where: { id: { in: rows.map((row) => row.id) } } }),
      rows.length,
    );
    record(model, n, model === 'staffMember' ? 30 : 326);
  } else record(model, n, rows.length);
}
for (const client of [db, school]) {
  const [result] = await client.$queryRawUnsafe(
    "SELECT count(*)::int AS n FROM pg_constraint WHERE contype='f' AND NOT convalidated",
  );
  assert.equal(result.n, 0);
}
const groups = await school.studentEnrollment.groupBy({ by: ['sectionId'], _count: true });
assert.equal(groups.length, 20);
assert(groups.every((g) => g._count === 20));
assert.equal(await school.studentGuardian.count({ where: { isPrimary: true } }), 400);
assert.equal(await school.learningTask.count({ where: { type: 'HOMEWORK' } }), 30);
assert.equal(await school.learningTask.count({ where: { type: 'ASSIGNMENT' } }), 20);
assert(await school.examinationMark.count({ where: { marks: { lt: 35 } } }));
assert(await school.examinationMark.count({ where: { marks: { gte: 35 } } }));
assert.equal(
  await school.staffSubjectAssignment.count({ where: { staffMemberId: id('staff0') } }),
  assignments.length,
);
assert.equal(
  await school.studentEnrollment.count({ where: { sectionId: { in: [...sections.keys()] } } }),
  students.size,
);
const report = [
  '# Local teacher validation · ' + dayKey,
  '',
  'Sahyadri Public School · teacher-lab.localhost · synthetic data only. Counts exclude operational logs, sessions and migration history.',
  '',
  '| Table Name | Records Created | Verification | Status |',
  '|---|---:|---|---|',
  ...counts,
  '',
  'Both databases have validated foreign keys. Each of the 20 sections has 20 enrolments. The 50 tasks comprise 30 homework items and 20 assignments.',
  '',
  '| API Endpoint | Method | HTTP Status | Test Result |',
  '|---|---|---:|---|',
  ...tests.values(),
  '',
  'The 401 overview tests cover missing authentication and a mismatched tenant. The 404 roster test covers an unassigned section. Password validation rejected seven characters and rotation invalidated the previous refresh token.',
  '',
  'Rahul Sharma has 5 sections, 2 subjects, 10 allocations, 100 students, 20 tasks, 30 visible exam schedules, 10 materials and 5 unread notifications. Completed registers today: ' +
    done +
    ' of 5.',
  '',
];
writeFileSync(new URL('../../../../docs/TEACHER_LAB_RESULTS.md', import.meta.url), report.join('\n'));
console.log('Verified ' + counts.length + ' tables and all Swagger teacher and school auth operations');
await Promise.all([db.$disconnect(), school.$disconnect()]);

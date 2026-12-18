import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { db, provision, id, schoolId, range, date, dayKey, iso, marker } from './context.mjs';
import { academicYearId, fixtures } from './fixtures.mjs';
assert.equal(marker, 'sunrise-timetable-v1');
const adminId = id('admin'),
  adminEmail = 'admin@sunrise.example.test';
const existing = await db.platformUser.findUnique({ where: { email: 'teacher@example.com' } });
const primary = existing?.id ?? id('user0');
const password = process.env.TEACHER_LAB_PASSWORD,
  adminPass = process.env.TIMETABLE_ADMIN_PASSWORD;
assert(password?.length >= 8 && adminPass?.length >= 12);
if (existing) {
  const known = await db.schoolMembership.findFirst({
    where: {
      platformUserId: primary,
      school: { slug: { in: ['teacher-lab', 'sunrise-public-school'] } },
      role: { code: 'TEACHER' },
    },
  });
  assert(known, 'Refusing to reuse a non-lab identity');
}
if (existing)
  assert(
    existing.firstName === 'Rahul' &&
      existing.lastName === 'Sharma' &&
      existing.isActive &&
      !existing.platformRole &&
      (await argon2.verify(existing.passwordHash, password)),
  );
assert(
  !(await db.school.count({
    where: { name: { equals: 'Sunrise Public School', mode: 'insensitive' }, id: { not: schoolId } },
  })),
);
const school = await provision();
const base = fixtures(),
  year = base.academicYear[0];
const days = [1, 2, 3, 4, 5, 6],
  sections = range(20, (i) => i);
const section = (s) => id('section' + s),
  staff = (t) => id('staff' + t),
  subject = (k) => id('subject' + k);
const span = {
  effectiveFrom: year.startDate,
  effectiveTo: year.endDate,
  createdBy: adminId,
  updatedBy: adminId,
};
const routineId = id('tt-routine');
const full = [
  '08:00',
  '08:15',
  '09:00',
  '09:45',
  '10:30',
  '10:45',
  '11:30',
  '12:15',
  '12:45',
  '13:30',
  '14:15',
  '15:00',
];
const periods = [null, 6].flatMap((dayOfWeek) => {
  let n = 0;
  return range(dayOfWeek ? 7 : 11, (i) => {
    const type = i === 0 ? 'ASSEMBLY' : i === 4 ? 'SHORT_BREAK' : i === 7 ? 'LUNCH_BREAK' : 'TEACHING';
    return {
      id: id('period' + dayOfWeek + '-' + i),
      routineId,
      dayOfWeek,
      name: type === 'TEACHING' ? 'Period ' + ++n : type,
      displayOrder: i + 1,
      type,
      startTime: full[i],
      endTime: full[i + 1],
    };
  });
});

const subjects = [
  'Mathematics',
  'Science',
  'English',
  'Hindi',
  'Social Science',
  'Computer Science',
  'Environmental Studies',
  'Sanskrit',
  'General Knowledge',
  'Physical Education',
  'Art and Craft',
  'Moral Science',
  'Library',
  'Music',
];
const curriculum = [
  [0, 2, 1, 3, 4, 5, 7, 9],
  [2, 0, 3, 1, 5, 4, 9, 10],
  [1, 3, 0, 2, 4, 7, 5, 12],
  [0, 1, 2, 3, 0, 4, 7, 8],
  [3, 0, 1, 2, 4, 5, 12, 10],
  [0, 2, 9, 5, 13],
];
const roster = [14, 12, 16, 10, 15, 18];
const grid = [];
for (const d of days) {
  const row = curriculum[d - 1],
    slots = periods.filter((p) => p.type === 'TEACHING' && p.dayOfWeek === (d === 6 ? 6 : null));
  const busy = [
    [0, 1, 2, 4, 5, 7],
    [1, 2, 3, 4, 6, 7],
    [0, 1, 3, 4, 5, 6],
    [0, 2, 3, 4, 6, 7],
    [1, 2, 3, 5, 6, 7],
    [0, 1, 2, 3],
  ][d - 1];
  for (const s of sections) {
    const list = row
      .map((_, i) => row[(i + (s === 14 ? 0 : s + d)) % row.length])
      .map((k) => (s < 10 ? ({ 1: 6, 4: 11, 7: 13 }[k] ?? k) : k));
    const ri = roster.indexOf(s),
      slot = busy[ri];
    if (slot != null && s !== 14) {
      const k = d === 6 ? 0 : (ri === 1 || ri === 3) !== (d % 2 === 0) ? 1 : 0,
        j = list.indexOf(k);
      assert(j >= 0);
      [list[j], list[slot]] = [list[slot], list[j]];
    }
    list.forEach((k, p) =>
      grid.push({ s, d, p, k, period: slots[p], t: p === slot ? 0 : null, key: [s, d, p].join('-') }),
    );
  }
}
const names =
  'Rahul_Sharma Priya_Singh Amit_Kumar Neha_Verma Vikram_Yadav Pooja_Gupta Anjali_Mishra Rohit_Patel Sunita_Devi Deepak_Joshi Kavita_Sharma Manish_Kumar Sneha_Kapoor Arjun_Mehta Ritu_Pandey'.split(
    ' ',
  );
const skills = [[0, 1], ...[2, 1, 3, 4, 5, 0, 9, 6, 7, 10, 8, 13, 2, 1].map((k) => [k])];
const first =
  'Asha Gita Mohan Shweta Nikhil Suman Diya Isha Pranav Aditya Aditi Swati Tejas Riya Kiran Sameer Jay Renu Divya Tanvi Pavan Seema Anita Rohan Shreya Meera Vishal Indu Maya Ashok Arun Komal Nidhi Sonia Vikas'.split(
    ' ',
  );
const family = 'Rao Nair Gupta Bose Kulkarni Reddy Sinha Iyer Desai Patel Roy Kapoor Jain Khan'.split(' ');
const load = (t, d) => grid.filter((e) => e.t === t && (!d || d === e.d)).length;
const free = (t, e) => !grid.some((x) => x.d === e.d && x.p === e.p && t === x.t);
const addStaff = (k) => {
  const i = skills.length;
  names.push(first[i % first.length] + '_' + family[i % family.length]);
  skills.push([k]);
  return i;
};
for (const k of subjects.keys()) {
  const lessons = grid.filter((e) => e.t === null && e.k === k);
  const needed = Math.max(
    2,
    Math.ceil(lessons.length / 26),
    ...lessons.map((e) => lessons.filter((x) => x.p === e.p && x.d === e.d).length),
  );
  while (skills.filter((a, i) => i && a.includes(k)).length < needed) addStaff(k);
  for (const e of lessons) {
    const candidates = skills.flatMap((a, i) =>
      i && a.includes(k) && free(i, e) && load(i, e.d) < 6 ? [i] : [],
    );
    const score = (t) => load(t) * 3 + load(t, e.d) - (grid.some((x) => x.s === e.s && x.t === t) ? 5 : 0);
    e.t = candidates.sort((a, b) => score(a) - score(b))[0] ?? addStaff(k);
  }
}
// Cross-trained subject pairs provide cover when every specialist is teaching.
for (const a of skills.slice(1)) a.push([1, 0, 8, 7, 8, 0, 1, 3, 4, 11, 13, 9, 2, 10][a[0]]);
for (const a of skills.slice(1)) if ([1, 4, 11].includes(a[0])) a.push(6);
for (const a of skills.slice(1)) if ([2, 3, 7, 8].includes(a[0])) a.push(12);
const faculty = skills.map((_, i) => i);
console.log('Faculty', names.length, faculty.map((i) => load(i)).join(','));
assert(faculty.every((t) => load(t) > 0 && load(t) <= 34));
const mappings = new Map();
function map(s, t, k) {
  assert(skills[t].includes(k));
  const key = id('map' + [s, t, k].join('-'));
  mappings.set(key, {
    id: key,
    sectionId: section(s),
    academicYearId,
    staffMemberId: staff(t),
    subjectId: subject(k),
  });
  return key;
}
for (const s of roster) for (const k of [0, 1]) map(s, 0, k);
const assigned = new Set([0]);
function home(s) {
  const t = grid.find((e) => e.s === s && !assigned.has(e.t)).t;
  assigned.add(t);
  return t;
}
const homes = [14, ...sections.filter((s) => s !== 14)].map((s, i) => ({
  id: id('home' + s),
  sectionId: section(s),
  academicYearId,
  room: 'Room ' + (101 + s),
  staffMemberId: staff(i ? home(s) : 0),
}));
const plans = sections.map((s) => ({
  id: id('tt-plan' + s),
  routineId,
  sectionId: section(s),
  name: base.schoolClass[s >> 1].name + ' ' + base.section[s].name,
  ...span,
  version: 1,
  status: 'PUBLISHED',
  publishedAt: new Date(),
  publishedBy: adminId,
}));
const entries = grid.map((e) => ({
  id: (e.id = id('tt-entry-' + e.key)),
  timetableId: plans[e.s].id,
  assignmentId: map(e.s, e.t, e.k),
  dayOfWeek: e.d,
  periodId: e.period.id,
  room: 'Room ' + (101 + e.s),
}));
for (const s of [0, 2, 4, 6, 14, 18]) {
  const archived = s === 18,
    plan = {
      ...plans[s],
      id: id('revision' + s),
      version: 2,
      status: archived ? 'ARCHIVED' : 'DRAFT',
      publishedAt: archived ? year.startDate : null,
      publishedBy: archived ? adminId : null,
      archivedAt: archived ? new Date() : null,
    };
  plans.push(plan);
  for (const e of entries.filter((x) => x.timetableId === plans[s].id))
    entries.push({ ...e, id: id('copy' + e.id), timetableId: plan.id });
}

// Anchor scenarios to the initial run so re-seeding cannot silently shift existing dates.
const anchor =
  (await school.staffLeaveRequest.findUnique({ where: { id: id('leave0') } }))?.fromDate ?? date(0);
const available = range(366, (n) => new Date(+year.startDate + n * 86400000)).filter(
  (d) => d <= year.endDate && d.getUTCDay(),
);
const dates = available.sort((a, b) => Math.abs(a - anchor) - Math.abs(b - anchor));
const take = (pred = () => true) => {
  const i = dates.findIndex(pred);
  assert(i >= 0, 'No remaining suitable working date');
  return dates.splice(i, 1)[0];
};
const leave = [],
  absences = [],
  covers = [],
  changes = [],
  notifications = [],
  events = [];
const user = (t) => (t ? id('user' + t) : primary);
function notify(t, title, body) {
  const key = 'sunrise-' + notifications.length;
  notifications.push({
    id: id(key),
    dedupeKey: key,
    userId: user(t),
    kind: 'REMINDER',
    title,
    body,
    target: '/teacher/timetable',
  });
}
const suitable = (e) => e.t && roster.includes(e.s) && skills[0].includes(e.k) && free(0, e);
for (let i = 0; i < 10; i++) {
  const when = take((d) =>
    i === 0
      ? grid.some((e) => e.d === d.getUTCDay() && suitable(e))
      : i === 1
        ? d > anchor
        : i === 2
          ? d < anchor
          : true,
  );
  const day = grid.filter((e) => e.d === when.getUTCDay());
  const incoming = day.find(suitable);
  const t =
    i === 0
      ? incoming.t
      : i === 1
        ? 0
        : day.find((e) => e.t && !leave.some((x) => x.staffMemberId === staff(e.t))).t;
  const reason = ['Medical appointment', 'Professional development', 'Family commitment'][i % 3];
  const createdAt = new Date(+when - 7 * 86400000);
  leave.push({
    id: id('leave' + i),
    staffMemberId: staff(t),
    fromDate: when,
    toDate: when,
    status: 'APPROVED',
    reason,
    createdAt,
    reviewedAt: new Date(+createdAt + 86400000),
    reviewedByUserId: adminId,
  });
  absences.push({
    id: id('away' + i),
    staffMemberId: staff(t),
    attendanceDate: when,
    status: 'EXCUSED',
    note: reason,
    markedBy: adminId,
  });
  const counts = new Map();
  for (const e of day.filter((x) => x.t === t)) {
    const subs = faculty.filter(
      (j) => j && skills[j].includes(e.k) && free(j, e) && load(j, e.d) + (counts.get(j) ?? 0) < 7,
    );
    const sub = i === 0 && incoming === e ? 0 : subs.sort((a, b) => load(a, e.d) - load(b, e.d))[0];
    assert(sub !== undefined, 'No eligible cover for ' + e.key + ' subject ' + e.k);
    counts.set(sub, (counts.get(sub) ?? 0) + 1);
    map(e.s, sub, e.k);
    covers.push({
      id: id('cover' + e.key + i),
      entryId: e.id,
      date: when,
      substituteTeacherId: staff(sub),
      reason,
      assignedBy: adminId,
      createdAt,
    });
    notify(
      sub,
      'Substitution assigned',
      iso(when) + ' ' + e.period.startTime + ' ' + subjects[e.k] + ' in Room ' + (101 + e.s),
    );
    notify(
      t,
      'Cover confirmed',
      names[sub].replace('_', ' ') + ' will cover ' + e.period.name + ' on ' + iso(when),
    );
  }
}
const cancelled = take();
const ce = grid.find(
  (e) => e.d === cancelled.getUTCDay() && e.t && skills.some((a, t) => t && a.includes(e.k) && free(t, e)),
);
const ct = faculty.find((t) => t && skills[t].includes(ce.k) && free(t, ce));
map(ce.s, ct, ce.k);
covers.push({
  id: id('cancelled-cover'),
  entryId: ce.id,
  date: cancelled,
  substituteTeacherId: staff(ct),
  reason: 'Training postponed',
  cancelledAt: new Date(),
  assignedBy: adminId,
});
function change(e, d, type, reason, times = {}) {
  changes.push({
    id: id(type + e.id + iso(d)),
    entryId: e.id,
    date: d,
    type,
    reason,
    ...times,
    createdBy: adminId,
  });
  notify(e.t, 'Timetable update', iso(d) + ' ' + e.period.name + ' - ' + reason);
}
for (const type of ['RESCHEDULED', 'CANCELLED'])
  for (let i = 0; i < 5; i++) {
    const d = take((x) => [1, 3, 4, 6].includes(x.getUTCDay())),
      e = grid.find((e) => e.d === d.getUTCDay() && e.t === 0 && e.p === 0);
    change(
      e,
      d,
      type,
      type === 'CANCELLED' ? 'Department review' : 'Extended assembly',
      type === 'CANCELLED' ? {} : { startTime: '08:20', endTime: '09:00' },
    );
  }
for (let i = 0; i < 2; i++) {
  const d = take((d) => d.getUTCDay() < 6);
  grid
    .filter((e) => e.d === d.getUTCDay() && e.p >= 5)
    .forEach((e) => change(e, d, 'HALF_DAY', 'Parent conferences'));
}
for (let i = 0; i < 15; i++) {
  const d = take((d) => (i >= 10 ? d.getUTCDay() === 6 : true));
  events.push({
    id: id('event' + i),
    title:
      i < 10
        ? 'Term break ' + (i + 1)
        : ['Science fair', 'Sports meet', 'Book exchange', 'Annual concert', 'Art exhibition'][i - 10],
    eventType: i < 10 ? 'HOLIDAY' : 'SCHOOL_EVENT',
    startDate: d,
    endDate: d,
    createdBy: adminId,
  });
}
const exam = take((d) => d > anchor && d.getUTCDay() === 6);
const staffRows = names.map((n, i) => {
  const [firstName, lastName] = n.split('_');
  return {
    id: staff(i),
    firstName,
    lastName,
    employeeNumber: 'TCH' + String(i + 1).padStart(3, '0'),
    email: i ? 'faculty' + i + '@sunrise.example.test' : 'teacher@example.com',
    phone: '000000' + String(i).padStart(4, '0'),
    type: 'TEACHING',
    designation: i ? 'Subject Teacher' : 'Class Teacher - 8-A',
    department: subjects[skills[i][0]],
    dateOfJoining: year.startDate,
  };
});
const accounts = [...staffRows, { email: adminEmail, firstName: 'Vidya', lastName: 'Rao' }];
const users = [],
  members = [];
for (const [i, { email, firstName, lastName }] of accounts.entries()) {
  const admin = email === adminEmail,
    platformUserId = admin ? adminId : user(i),
    roleId = id(admin ? 'SCHOOL_ADMIN' : 'TEACHER');
  const record = await db.platformUser.findUnique({ where: { email } });
  const secret = admin ? adminPass : i === 0 ? password : null;
  if (record) {
    assert(
      record.id === platformUserId &&
        record.isActive &&
        !record.platformRole &&
        (!secret || (await argon2.verify(record.passwordHash, secret))),
      'Unexpected account ' + email,
    );
  } else
    users.push({
      id: platformUserId,
      email,
      firstName,
      lastName,
      passwordHash: await argon2.hash(secret ?? randomBytes(24).toString('hex'), { type: argon2.argon2id }),
    });
  members.push({ id: id('membership' + i), schoolId, platformUserId, roleId, status: 'ACTIVE' });
}
await db.$transaction(async (tx) => {
  if (users.length) await tx.platformUser.createMany({ data: users });
  for (const m of members) {
    const old = await tx.schoolMembership.findUnique({ where: { id: m.id } });
    if (old) assert(Object.keys(m).every((k) => old[k] === m[k]));
    else await tx.schoolMembership.create({ data: m });
  }
});
const rows = {
  ...Object.fromEntries(
    [
      'academicYear',
      'schoolClass',
      'section',
      'student',
      'guardian',
      'studentGuardian',
      'studentEnrollment',
    ].map((k) => [k, base[k]]),
  ),
  subject: subjects.map((name, i) => ({ id: subject(i), name, code: 'SUB' + (i + 1) })),
  staffMember: staffRows,
  schoolUserProfile: faculty.map((t) => ({
    id: id('profile' + t),
    platformUserId: user(t),
    displayName: names[t].replace('_', ' '),
  })),
  sectionHomeroom: homes,
  staffSubjectAssignment: [...mappings.values()],
  schoolRoutine: [
    {
      id: routineId,
      ...span,
      name: 'Sunrise day school',
      academicYearId,
      workingDays: days,
      startTime: '08:00',
      endTime: '15:00',
      timezone: 'Asia/Kolkata',
    },
  ],
  schoolPeriod: periods,
  schoolTimetable: plans,
  schoolTimetableEntry: entries,
  staffLeaveRequest: leave,
  staffAttendance: absences,
  schoolTimetableSubstitution: covers,
  schoolTimetableException: changes,
  schoolCalendarEvent: events,
  schoolNotification: notifications,
  examination: [
    {
      id: id('exam'),
      academicYearId,
      name: 'Mathematics unit test',
      type: 'UNIT_TEST',
      status: 'SCHEDULED',
      startDate: exam,
      endDate: exam,
      createdBy: adminId,
    },
  ],
  examSchedule: sections.map((s) => ({
    id: id('exam' + s),
    examinationId: id('exam'),
    sectionId: section(s),
    subjectId: subject(0),
    examDate: exam,
    startTime: '12:45',
    durationMinutes: 45,
    maximumMarks: 50,
    passingMarks: 18,
  })),
};
await school.$transaction(
  async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(478216)');
    for (const [model, data] of Object.entries(rows)) {
      const result = await tx[model].createMany({ data, skipDuplicates: true });
      const count = await tx[model].count({
        where:
          model === 'studentGuardian'
            ? { studentId: { in: data.map((r) => r.studentId) } }
            : { id: { in: data.map((r) => r.id) } },
      });
      assert.equal(count, data.length, model);
      console.log(model, count, 'added', result.count);
    }
  },
  { timeout: 60000 },
);
await Promise.all([school.$disconnect(), db.$disconnect()]);

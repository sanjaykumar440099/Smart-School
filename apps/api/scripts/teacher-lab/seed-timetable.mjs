import assert from 'node:assert/strict';
import argon2 from 'argon2';
import { db, tenant, id, schoolId, range, date, dayKey, iso } from './context.mjs';
import { academicYearId, rahulSections } from './fixtures.mjs';
const school = await tenant();
const adminId = id('schedule-admin'),
  roleId = id('SCHOOL_ADMIN'),
  email = 'schedule-admin@example.test';
const password = process.env.TIMETABLE_ADMIN_PASSWORD;
assert(password?.length >= 12, 'Set TIMETABLE_ADMIN_PASSWORD for this local lab only');
const existing = await db.platformUser.findUnique({ where: { email }, include: { memberships: true } });
if (existing) {
  assert(
    existing.id === adminId &&
      existing.memberships.length === 1 &&
      existing.memberships[0].schoolId === schoolId &&
      existing.memberships[0].roleId === roleId &&
      !existing.platformRole &&
      (await argon2.verify(existing.passwordHash, password)),
    'Account collision or wrong password',
  );
} else {
  const passwordHash = await argon2.hash(password, { type: argon2.argon2id });
  await db.$transaction(async (tx) => {
    const perm = await tx.permission.findUniqueOrThrow({ where: { code: 'school:staff:manage' } });
    await tx.schoolRole.create({
      data: {
        id: roleId,
        schoolId,
        code: 'SCHOOL_ADMIN',
        displayName: 'Timetable administrator',
        isSystem: true,
      },
    });
    await tx.rolePermission.create({ data: { roleId, permissionId: perm.id } });
    await tx.platformUser.create({
      data: { id: adminId, email, passwordHash, firstName: 'Vidya', lastName: 'Rao' },
    });
    await tx.schoolMembership.create({
      data: { id: id('schedule-membership'), platformUserId: adminId, schoolId, roleId, status: 'ACTIVE' },
    });
  });
}
const staff =
  'Nisha_Kulkarni Ajay_Dube Shalini_Bose Amit_Joshi Sunil_Nair Bhavna_Rao Nitin_Sharma Shreya_Das Rahul_Singh Aruna_Pai Anita_Shah Amar_Patil Neha_Kumar Jaya_Iyer Ashok_Mishra Kapil_Roy Harsha_Reddy Sudha_Desai Isha_Jain Suman_Devi'.split(
    ' ',
  );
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
const section = (i) => id('section' + i),
  teacher = (i) => id('tt-teacher' + i);
const days = [1, 2, 3, 4, 5, 6];
const counts = await school.$transaction(
  async (tx) => {
    await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(478206)');
    const year = await tx.academicYear.findUniqueOrThrow({ where: { id: academicYearId, isCurrent: true } });
    const span = {
      effectiveFrom: year.startDate,
      effectiveTo: year.endDate,
      createdBy: adminId,
      updatedBy: adminId,
    };
    const maps = new Map(),
      entries = [],
      plans = [];
    const add = async (model, rows) => {
      const found = await tx[model].findMany({ where: { id: { in: rows.map((x) => x.id) } } });
      const ids = new Set(found.map((x) => x.id));
      const missing = rows.filter((x) => !ids.has(x.id));
      if (missing.length) await tx[model].createMany({ data: missing });
      console.log(model, missing.length, 'inserted');
    };
    await add(
      'staffMember',
      staff.map((person, i) => {
        const [firstName, lastName] = person.split('_');
        return {
          id: teacher(i),
          firstName,
          lastName,
          employeeNumber: 'TT' + (101 + i),
          dateOfJoining: year.startDate,
          department: 'Academics',
          designation: 'Subject Teacher',
          type: 'TEACHING',
          email: 'faculty' + i + '@teacher-lab.example.test',
          phone: '00000400' + String(i).padStart(2, '0'),
        };
      }),
    );
    await add('schoolRoutine', [
      {
        id: routineId,
        ...span,
        name: 'Day school',
        academicYearId,
        workingDays: days,
        startTime: full[0],
        endTime: full.at(-1),
      },
    ]);
    await add('schoolPeriod', periods);
    for (let s = 0; s < 20; s++) {
      const timetableId = id('tt-plan' + s);
      plans.push({
        id: timetableId,
        ...span,
        sectionId: section(s),
        routineId,
        name: 'Class ' + (1 + Math.floor(s / 2)) + (s % 2 ? ' B' : ' A'),
        version: 1,
        status: 'PUBLISHED',
        publishedAt: new Date(),
        publishedBy: adminId,
      });
      for (const dayOfWeek of days) {
        const slots = periods.filter(
          (p) => p.type === 'TEACHING' && p.dayOfWeek === (dayOfWeek === 6 ? 6 : null),
        );
        slots.forEach((p, i) => {
          const rahul = rahulSections.indexOf(s) === i;
          const faculty = (s + i + dayOfWeek) % 20;
          const k = rahul ? (dayOfWeek + i) % 2 : faculty % 10;
          const assignmentId = id('tt-mapping-' + [s, faculty, k].join('-'));
          maps.set(assignmentId, {
            id: assignmentId,
            academicYearId,
            staffMemberId: teacher(faculty),
            sectionId: section(s),
            subjectId: id('subject' + k),
          });
          entries.push({
            id: id('tt-entry-' + [s, dayOfWeek, i].join('-')),
            dayOfWeek,
            periodId: p.id,
            timetableId,
            assignmentId: rahul ? id('mapping' + s + '-' + k) : assignmentId,
            room: 'Room ' + (101 + s),
          });
        });
      }
    }
    plans.push({
      ...plans[0],
      id: id('tt-draft'),
      version: 2,
      status: 'DRAFT',
      publishedAt: null,
      publishedBy: null,
      name: 'Next revision',
    });
    await add('staffSubjectAssignment', [...maps.values()]);
    await add('schoolTimetable', plans);
    await add('schoolTimetableEntry', entries);
    const holiday = await tx.schoolCalendarEvent.findMany({
      where: { eventType: 'HOLIDAY', status: 'SCHEDULED' },
    });
    const covers = [];
    for (let n = 1; n < 15 && covers.length < 2; n++) {
      const d = date(n),
        day = d.getUTCDay();
      if (!day || d > year.endDate || holiday.some((h) => h.startDate <= d && d <= h.endDate)) continue;
      const s = rahulSections[covers.length],
        i = covers.length;
      covers.push({
        id: id('tt-cover' + i),
        entryId: id('tt-entry-' + [s, day, i].join('-')),
        date: d,
        substituteTeacherId: teacher((s + i + day) % 20),
        reason: 'Teacher training workshop',
        assignedBy: adminId,
      });
    }
    await add('schoolTimetableSubstitution', covers);
    const rows = await tx.schoolTimetableEntry.findMany({
      where: { timetable: { status: 'PUBLISHED' } },
      include: { period: true, assignment: true, timetable: true },
    });
    assert.equal(rows.length, 900);
    const booked = new Set();
    for (const e of rows) {
      assert.equal(e.assignment.sectionId, e.timetable.sectionId);
      for (const resource of [e.assignment.staffMemberId, e.room, e.timetable.sectionId]) {
        const key = [resource, e.dayOfWeek, e.period.startTime].join('/');
        assert(!booked.has(key), 'Double booking');
        booked.add(key);
      }
    }
    return {
      date: dayKey,
      staff: await tx.staffMember.count(),
      plans: await tx.schoolTimetable.count(),
      periods: await tx.schoolPeriod.count(),
      entries: rows.length,
      mappings: await tx.staffSubjectAssignment.count(),
      covers: await tx.schoolTimetableSubstitution.count(),
    };
  },
  { timeout: 30000 },
);
console.log(counts);
await Promise.all([school.$disconnect(), db.$disconnect()]);

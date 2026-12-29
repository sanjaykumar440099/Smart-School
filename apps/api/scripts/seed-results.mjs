import { grantModuleMenus } from '../dist/schools/module-menu-access.js';
import { db, id, store } from './teacher-lab/context.mjs';
import { PrismaClient } from '@smart-school/database-clients/school';
import { PrismaPg } from '@prisma/adapter-pg';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import argon2 from 'argon2';
import assert from 'node:assert/strict';
const schoolId = id('builder-lab-v1-greenvalley'),
  actor = id('builder-local-school');
const school = await db.school.findFirstOrThrow({
  where: { id: schoolId, slug: 'greenvalley' },
});
const { connectionString } = await store.get(
  'local-secret://school/' + schoolId,
);
assert.equal(
  new URL(connectionString).host,
  'localhost:15432'.replace(
    'localhost',
    new URL(connectionString).hostname === '127.0.0.1'
      ? '127.0.0.1'
      : 'localhost',
  ),
);
assert.equal(
  new URL(connectionString).pathname,
  '/ss_' + schoolId.replaceAll('-', ''),
);
const c = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
await c.schoolDatabaseMetadata.findFirstOrThrow({ where: { schoolId } });
console.log(
  await c.student.count(),
  await c.academicYear.findMany(),
  await c.$queryRaw`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename LIKE '%migration%'`,
  await db.permission.findMany({ where: { code: 'school:portal:read' } }),
);
if (process.argv.includes('--scenarios')) {
  const key = (k) => id('greenvalley-results-' + k),
    guardianId = key('scenario-guardian'),
    platformUserId = key('scenario-parent'),
    email = 'scenarios@example.test';
  await c.academicYear.findUniqueOrThrow({ where: { id: key('year') } });
  const path = homedir() + '/.smart-school-result-scenarios-local.json';
  if (!existsSync(path))
    writeFileSync(
      path,
      JSON.stringify({
        email,
        password: randomBytes(20).toString('hex') + 'Ax4!',
        exam: key('exam1'),
      }),
      { flag: 'wx', mode: 0o600 },
    );
  const { password } = JSON.parse(readFileSync(path));
  await db.platformUser.upsert({
    where: { id: platformUserId },
    create: {
      id: platformUserId,
      email,
      firstName: 'Test',
      lastName: 'Guardian',
      passwordHash: await argon2.hash(password),
    },
    update: {},
  });
  await db.schoolMembership.createMany({
    data: [{ schoolId, platformUserId, roleId: key('role'), status: 'ACTIVE' }],
    skipDuplicates: true,
  });
  await c.$transaction(async (tx) => {
    await tx.guardian.upsert({
      where: { id: guardianId },
      create: {
        id: guardianId,
        firstName: 'Test',
        lastName: 'Guardian',
        phone: '9000000201',
        email,
      },
      update: {},
    });
    await tx.studentGuardian.createMany({
      data: [2, 3, 4, 5].map((i) => ({
        studentId: key('student8A-' + i),
        guardianId,
        relationship: 'Guardian',
        isPrimary: false,
      })),
      skipDuplicates: true,
    });
    await tx.portalGuardianAccount.createMany({
      data: [{ guardianId, platformUserId, linkedBy: actor }],
      skipDuplicates: true,
    });
  });
  console.log(
    'Demo scenarios ready',
    await c.examinationMark.count(),
    await c.studentAttendance.count(),
  );
}
if (!process.argv.includes('--populate')) {
  await db.$disconnect();
  await c.$disconnect();
  process.exit(0);
}

const { execFileSync } = await import('node:child_process');
execFileSync(
  process.execPath,
  [
    'node_modules/prisma/build/index.js',
    'migrate',
    'deploy',
    '--config',
    'prisma.school.config.ts',
  ],
  {
    cwd: '../..',
    env: { ...process.env, SCHOOL_DATABASE_URL: connectionString },
    stdio: 'inherit',
  },
);
const uid = (k) => id('greenvalley-results-' + k),
  year = uid('year');
if (await c.academicYear.findUnique({ where: { id: year } })) {
  console.log('Demo already installed');
  process.exit(0);
}
assert.equal(await c.student.count(), 0);
const file = homedir() + '/.smart-school-results-local.json';
if (!existsSync(file))
  writeFileSync(
    file,
    JSON.stringify({
      parent: randomBytes(15).toString('hex') + 'Ax4!',
      other: randomBytes(15).toString('hex') + 'Bn4!',
    }),
    { flag: 'wx', mode: 0o600 },
  );
const pw = JSON.parse(readFileSync(file));
const roleId = uid('role');
await db.schoolRole.upsert({
  where: { id: roleId },
  create: {
    schoolId,
    id: roleId,
    code: 'PARENT',
    displayName: 'Parent',
    isSystem: true,
  },
  update: {},
});
const permission = await db.permission.findUniqueOrThrow({
  where: { code: 'school:portal:read' },
});
await db.rolePermission.createMany({
  data: [{ roleId, permissionId: permission.id }],
  skipDuplicates: true,
});
await db.$transaction(async (tx) => {
  await tx.schoolModule.createMany({
    data: ['portal', 'examinations'].map(moduleCode => ({schoolId, moduleCode})),
    skipDuplicates: true,
  });
  const exams = await tx.schoolModule.findUniqueOrThrow({
    where: {schoolId_moduleCode: {schoolId, moduleCode: 'examinations'}},
  });
  if (exams.enabled) await grantModuleMenus(tx, schoolId, 'examinations');
});
const names = [
  'Rahul',
  'Neha',
  'Kiran',
  'Manav',
  'Geeta',
  'Arun',
  'Lata',
  'Ajay',
  'Meena',
  'Kabir',
];
const students = [],
  guardians = [],
  links = [],
  accounts = [],
  enrollments = [],
  classes = [],
  sections = [],
  attendance = [],
  users = [],
  memberships = [],
  marks = [],
  decisions = [],
  schedules = [],
  bands = [];
const start = new Date().getFullYear() - (new Date().getMonth() < 3 ? 1 : 0),
  date = (d) => new Date(Date.UTC(start, 3, 1 + d));
const subjects = [
  'English',
  'Hindi',
  'Mathematics',
  'Science',
  'Social Science',
  'Computer',
].map((name, i) => ({ id: uid('subject' + i), name, code: 'S' + i }));
const exams = [
  'Unit Test 1',
  'Unit Test 2',
  'Half-Yearly Examination',
  'Annual Examination',
].map((name, i) => ({
  id: uid('exam' + i),
  name,
  academicYearId: year,
  type: ['UNIT_TEST', 'UNIT_TEST', 'MID_TERM', 'FINAL'][i],
  status: i === 1 ? 'MARKS_ENTRY' : 'COMPLETED',
  startDate: date(20 + i * 60),
  endDate: date(26 + i * 60),
  createdBy: actor,
}));
for (const e of exams)
  for (const [j, min] of [91, 81, 71, 61, 51, 41, 33, 0].entries())
    bands.push({
      examinationId: e.id,
      grade: ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D', 'E'][j],
      minimumPercent: min,
    });
for (let n = 1; n <= 10; n++) {
  const schoolClassId = uid('class' + n);
  classes.push({ id: schoolClassId, name: 'Class ' + n, sortOrder: n });
  for (const name of ['A', 'B']) {
    const tag = n + name,
      sectionId = uid(tag);
    sections.push({ id: sectionId, schoolClassId, name });
    for (const [i, e] of exams.entries())
      subjects.forEach((subject, j) =>
        schedules.push({
          id: uid(tag + '_' + i + j),
          sectionId,
          subjectId: subject.id,
          examinationId: e.id,
          examDate: date(20 + i * 60 + j),
          startTime: '09:00',
          durationMinutes: 90,
          maximumMarks: 100,
          passingMarks: 33,
        }),
      );
    for (let j = 0; j < 10; j++) {
      const ref = tag + '-' + j,
        studentId = uid('student' + ref),
        guardianId = uid('guardian' + ref),
        platformUserId = uid('parent' + ref),
        lastName = [
          'Sharma',
          'Joshi',
          'Khan',
          'Das',
          'Gupta',
          'Singh',
          'Patel',
          'Rao',
          'Jain',
          'Kumar',
        ][j];
      const email =
        (ref === '8A-0'
          ? 'rahul.sharma'
          : ref === '8A-1'
            ? 'neha.joshi'
            : 'gv-' + ref.toLowerCase()) + '@example.test';
      students.push({
        id: studentId,
        firstName: [
          'Aarav',
          'Isha',
          'Zara',
          'Neil',
          'Arjun',
          'Aditi',
          'Mehul',
          'Tara',
          'Yash',
          'Riya',
        ][j],
        lastName,
        gender: 'PREFER_NOT_TO_SAY',
        dateOfBirth: new Date(Date.UTC(start - n - 5, j, 10)),
        admissionNumber: 'GV-' + tag + '-' + (101 + j),
      });
      guardians.push({
        id: guardianId,
        firstName: names[j],
        lastName,
        email,
        phone: '90000' + String(students.length).padStart(5, '0'),
      });
      links.push({
        studentId,
        guardianId,
        isPrimary: true,
        relationship: 'Parent',
      });
      if (ref === '5B-1')
        links.push({
          studentId,
          guardianId: uid('guardian8A-0'),
          relationship: 'Parent',
          isPrimary: false,
        });
      accounts.push({ guardianId, platformUserId, linkedBy: actor });
      users.push({
        id: platformUserId,
        email,
        firstName: names[j],
        lastName,
        passwordHash: await argon2.hash(
          ref === '8A-0'
            ? pw.parent
            : ref === '8A-1'
              ? pw.other
              : randomBytes(32),
        ),
      });
      memberships.push({ schoolId, platformUserId, roleId, status: 'ACTIVE' });
      enrollments.push({
        studentId,
        sectionId,
        rollNumber: String(101 + j),
        academicYearId: year,
      });
      for (let d = 0; d < 25; d++)
        attendance.push({
          studentId,
          sectionId,
          academicYearId: year,
          attendanceDate: date(d),
          status: d === j ? 'ABSENT' : 'PRESENT',
          markedBy: actor,
        });
      exams.forEach((e, i) => {
        decisions.push({
          studentId,
          examinationId: e.id,
          withheld: j === 5,
          outcome:
            j === 4 ? 'COMPARTMENT' : j === 0 && i === 3 ? 'PROMOTED' : null,
          teacherRemark: 'Keep a weekly reading journal.',
          principalRemark: 'Continue practising regularly.',
          nextClass: j === 0 && i === 3 && n < 10 ? 'Class ' + (n + 1) : null,
        });
        subjects.forEach((_, k) =>
          marks.push({
            studentId,
            scheduleId: uid(tag + '_' + i + k),
            status: j === 3 ? 'ABSENT' : 'SCORED',
            marks:
              j === 3
                ? null
                : j === 0
                  ? [85, 90, 95, 88, 82, 96][k]
                  : j === 2
                    ? 25
                    : j === 4 && !k
                      ? 28
                      : 50 + ((j * 5 + k + i) % 35),
            enteredBy: actor,
          }),
        );
      });
    }
  }
}
await db.$transaction(async (tx) => {
  await tx.platformUser.createMany({ data: users, skipDuplicates: true });
  assert.equal(
    await tx.platformUser.count({
      where: { id: { in: users.map((x) => x.id) } },
    }),
    200,
  );
  await tx.schoolMembership.createMany({
    data: memberships,
    skipDuplicates: true,
  });
});
await c.$transaction(
  async (tx) => {
    await tx.academicYear.create({
      data: {
        id: year,
        name: start + '-' + (start + 1),
        isCurrent: true,
        startDate: date(0),
        endDate: new Date(Date.UTC(start + 1, 2, 31)),
      },
    });
    for (const [key, data] of Object.entries({
      schoolClass: classes,
      section: sections,
      student: students,
      guardian: guardians,
      studentGuardian: links,
      portalGuardianAccount: accounts,
      studentEnrollment: enrollments,
      subject: subjects,
      examination: exams,
      examinationGradeBand: bands,
      examSchedule: schedules,
      examinationMark: marks,
      studentAttendance: attendance,
      reportDecision: decisions,
    }))
      await tx[key].createMany({ data });
  },
  { timeout: 60000 },
);
console.log(
  'records',
  await c.student.count(),
  await c.examinationMark.count(),
);
await c.$disconnect();
await db.$disconnect();

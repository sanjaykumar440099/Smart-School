import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as Platform } from '@smart-school/database-clients/platform';
import { PrismaClient as School } from '@smart-school/database-clients/school';
config({ path: fileURLToPath(new URL('../../../.env', import.meta.url)), quiet: true });
const platform = new URL(process.env.PLATFORM_DATABASE_URL),
  tenant = new URL(process.env.PLATFORM_DB_ADMIN_URL);
for (const url of [platform, tenant]) url.searchParams.delete('schema');
if (
  !process.argv.includes('--local-demo') ||
  !['development', 'test', undefined].includes(process.env.NODE_ENV) ||
  platform.pathname != '/smart_school_platform' ||
  [platform, tenant].some((u) => !['localhost', '127.0.0.1'].includes(u.hostname) || u.search)
)
  throw Error('Local development only');
const db = new Platform({ adapter: new PrismaPg({ connectionString: platform.href }) });
const school = await db.school.findUniqueOrThrow({ where: { slug: 'maple-grove-demo' } });
const schoolId = school.id;
await db.schoolDomain.findFirstOrThrow({
  where: { schoolId, hostname: 'maple-grove-demo.localhost', verifiedAt: { not: null } },
});
const role = await db.schoolRole.findFirstOrThrow({ where: { schoolId, code: 'TEACHER' } });
tenant.pathname = '/ss_' + schoolId.replaceAll('-', '');
const client = new School({ adapter: new PrismaPg({ connectionString: tenant.href }) });
await client.schoolDatabaseMetadata.findUniqueOrThrow({ where: { schoolId } });
const id = (key) =>
  createHash('sha256')
    .update(schoolId + ':teacher-demo:' + key)
    .digest('hex')
    .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');
const path = join(homedir(), '.smart-school-teacher-demo-' + schoolId + '.json');
const list = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const names = ['Ananya Rao', 'Kabir Jain', 'Nisha Das', 'Vivek Lal', 'Maya Sen'];
if (!existsSync(path))
  writeFileSync(
    path,
    JSON.stringify(
      names.map((_, i) => ({
        email: 'maple.teacher' + (i + 1) + '@example.test',
        password: randomBytes(18).toString('base64url'),
      })),
      null,
      2,
    ),
    { mode: 0o600, flag: 'wx' },
  );
const accounts = JSON.parse(readFileSync(path, 'utf8'));
const day = (n) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + n));
const now = new Date(),
  year = now.getUTCFullYear() - (now.getUTCMonth() < 3 ? 1 : 0);
const academicYearId = id('year' + year);
if (await client.academicYear.findFirst({ where: { isCurrent: true, id: { not: academicYearId } } }))
  throw Error('Existing current year, refusing to change it');
const staff = names.map((name, i) => ({
  id: id('staff' + i),
  firstName: name.split(' ')[0],
  lastName: name.split(' ')[1],
  employeeNumber: 'DEMO-T' + i,
  email: accounts[i].email,
  phone: '900000000' + i,
  type: 'TEACHING',
  designation: 'Teacher',
  dateOfJoining: day(-200),
}));
await db.$transaction(
  async (tx) => {
    for (const [i, t] of staff.entries()) {
      const platformUserId = id('user' + i);
      const user = await tx.platformUser.upsert({
        where: { id: platformUserId },
        update: {},
        create: {
          id: platformUserId,
          email: t.email,
          firstName: t.firstName,
          lastName: t.lastName,
          passwordHash: await argon2.hash(accounts[i].password),
        },
      });
      if (
        user.email !== t.email ||
        user.platformRole ||
        !(await argon2.verify(user.passwordHash, accounts[i].password))
      )
        throw Error('Account conflict. Existing passwords are never overwritten.');
      await tx.schoolMembership.upsert({
        where: { id: id('member' + i) },
        update: {},
        create: { id: id('member' + i), platformUserId, schoolId, roleId: role.id, status: 'ACTIVE' },
      });
    }
  },
  { timeout: 30000 },
);
const students = list(100, (i) => ({
  id: id('student' + i),
  admissionNumber: 'DEMO-' + (1001 + i),
  firstName: ['Aarav', 'Isha', 'Rohan', 'Tara', 'Neel', 'Zoya', 'Arjun', 'Priya', 'Dev', 'Sara'][i % 10],
  lastName: ['Sen', 'Shah', 'Khan', 'Verma', 'Das', 'Roy', 'Singh', 'Paul', 'Rao', 'Gupta'][
    Math.floor(i / 10)
  ],
  gender: i % 2 ? 'FEMALE' : 'MALE',
  dateOfBirth: new Date(Date.UTC(year - 6 - Math.floor(i / 10), i % 12, 1 + (i % 27))),
}));
const subjects = ['Mathematics', 'English', 'Science', 'Hindi', 'Geography', 'History', 'Art', 'Computing'];
const scope = (i) => ({
  academicYearId,
  sectionId: id('section' + (i % 20)),
  subjectId: id('subject' + (i % 8)),
});
const add = (model, data) => model.createMany({ data, skipDuplicates: true });
await client.$transaction(
  async (tx) => {
    await add(tx.academicYear, [
      {
        id: academicYearId,
        name: year + '–' + (year + 1),
        startDate: new Date(year + '-04-01'),
        endDate: new Date(year + 1 + '-03-31'),
        isCurrent: true,
      },
    ]);
    await add(
      tx.schoolClass,
      list(10, (i) => ({ id: id('class' + i), name: 'Class ' + (i + 1), sortOrder: i + 1 })),
    );
    await add(
      tx.section,
      list(20, (i) => ({
        id: id('section' + i),
        schoolClassId: id('class' + Math.floor(i / 2)),
        name: i % 2 ? 'B' : 'A',
      })),
    );
    await add(tx.staffMember, staff);
    await add(
      tx.subject,
      subjects.map((name, i) => ({ name, id: id('subject' + i), code: 'DM' + i })),
    );
    await add(
      tx.staffSubjectAssignment,
      list(20, (i) => ({ id: id('mapping' + i), ...scope(i), staffMemberId: staff[i % 5].id })),
    );
    await add(tx.student, students);
    await add(
      tx.studentEnrollment,
      students.map((s, i) => ({
        studentId: s.id,
        academicYearId,
        sectionId: scope(Math.floor(i / 5)).sectionId,
      })),
    );
    await add(
      tx.studentAttendance,
      students.flatMap((s, i) =>
        list(30, (j) => ({
          id: id('att' + i + '-' + j),
          studentId: s.id,
          academicYearId,
          sectionId: scope(Math.floor(i / 5)).sectionId,
          attendanceDate: day(-j),
          status: (i + j) % 9 ? 'PRESENT' : 'ABSENT',
          markedBy: id('user' + (Math.floor(i / 5) % 5)),
        })),
      ),
    );
    await add(
      tx.learningTask,
      list(35, (i) => ({
        id: id('task' + i),
        ...scope(i),
        type: i < 20 ? 'HOMEWORK' : 'ASSIGNMENT',
        title: subjects[i % 8] + ' · Unit ' + (1 + Math.floor(i / 8)),
        instructions: 'Review the lesson and write five key points in your notebook.',
        dueDate: day(i % 7),
        maximumScore: 20,
        status: i % 3 ? 'PUBLISHED' : 'DRAFT',
        assignedBy: id('user' + (i % 5)),
      })),
    );
    await add(
      tx.learningMaterial,
      list(20, (i) => ({
        id: id('resource' + i),
        ...scope(i),
        title: subjects[i % 8] + ' • NCERT',
        resourceUrl: 'https://ncert.nic.in/textbook.php',
        createdBy: id('user' + (i % 5)),
      })),
    );
    await add(
      tx.examination,
      list(5, (i) => ({
        id: id('exam' + i),
        academicYearId,
        name: 'Unit test ' + (i + 1),
        type: 'UNIT_TEST',
        startDate: day(-i),
        endDate: day(-i),
        status: 'MARKS_ENTRY',
        createdBy: id('user' + i),
      })),
    );
    await add(
      tx.examSchedule,
      list(20, (i) => ({
        id: id('schedule' + i),
        examinationId: id('exam' + (i % 5)),
        sectionId: scope(i).sectionId,
        subjectId: scope(i).subjectId,
        examDate: day(-(i % 5)),
        startTime: '10:00',
        durationMinutes: 60,
        maximumMarks: 50,
        passingMarks: 18,
      })),
    );
    await add(
      tx.examinationMark,
      students.map((s, i) => ({
        studentId: s.id,
        scheduleId: id('schedule' + Math.floor(i / 5)),
        marks: 14 + (i % 37),
        enteredBy: id('user' + (Math.floor(i / 5) % 5)),
      })),
    );
    await add(
      tx.schoolNotification,
      list(20, (i) => ({
        userId: id('user' + (i % 5)),
        dedupeKey: 'demo-' + i,
        kind: 'SCHOOL',
        title: subjects[i % 8] + ' review',
        body: 'Please review your class records before Friday.',
        titleHi: 'कक्षा समीक्षा',
        bodyHi: 'शुक्रवार से पहले कक्षा के रिकॉर्ड जाँचें।',
        target: '/teacher',
      })),
    );
    await add(
      tx.schoolAnnouncement,
      list(10, (i) => ({
        id: id('notice' + i),
        title:
          ['Science fair', 'Reading week', 'Art festival', 'Sports day', 'Parent meeting'][i % 5] +
          ' • ' +
          (i + 1),
        body: 'Meet in the school auditorium after assembly.',
        audience: 'SCHOOL',
        status: 'PUBLISHED',
        publishedAt: day(-i),
        createdBy: id('user0'),
      })),
    );
    await add(
      tx.schoolCalendarEvent,
      ['Winter holiday', 'Annual day'].map((title, i) => ({
        id: id('event' + i),
        title,
        eventType: i ? 'SCHOOL_EVENT' : 'HOLIDAY',
        startDate: day(i + 1),
        endDate: day(i + 1),
        createdBy: id('user0'),
      })),
    );
  },
  { timeout: 30000 },
);
console.log('Maple Grove demo ready. Local credentials:', path);
await Promise.all([db.$disconnect(), client.$disconnect()]);

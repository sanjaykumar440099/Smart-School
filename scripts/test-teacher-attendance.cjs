const { execFileSync } = require('node:child_process'),
  assert = require('node:assert/strict'),
  crypto = require('node:crypto'),
  path = require('node:path');
process.chdir(path.resolve(__dirname, '..'));
const api = require('node:module').createRequire(path.resolve('apps/api/package.json'));
const { AttendanceService } = api('./dist/attendance/attendance.service.js');
const { PrismaPg } = api('@prisma/adapter-pg');
const { PrismaClient } = require('../packages/database-clients/dist/school/client.js');
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: 'pipe' }).trim();
(async () => {
  const password = crypto.randomBytes(20).toString('hex');
  const id = docker(
    'run',
    '-d',
    '--rm',
    '--tmpfs',
    '/var/lib/postgresql:rw',
    '-p',
    '127.0.0.1::5432',
    '-e',
    'POSTGRES_PASSWORD=' + password,
    'postgres:18.7-bookworm',
  );
  let db, platform;
  try {
    const port = docker('port', id, '5432/tcp').split(':').pop();
    const connectionString = 'postgresql://postgres:' + password + '@127.0.0.1:' + port + '/postgres';
    for (let i = 0; i < 60; i++) {
      try {
        docker('exec', id, 'pg_isready', '-h', '127.0.0.1');
        break;
      } catch {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--config', 'prisma.school.config.ts'],
      { env: { ...process.env, SCHOOL_DATABASE_URL: connectionString }, stdio: 'pipe' },
    );
    docker('exec', id, 'createdb', '-U', 'postgres', 'platform_test');
    const platformUrl = connectionString.replace(/postgres$/, 'platform_test');
    execFileSync(
      process.execPath,
      ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--config', 'prisma.platform.config.ts'],
      { env: { ...process.env, PLATFORM_DATABASE_URL: platformUrl }, stdio: 'pipe' },
    );
    const { PrismaClient: Platform } = require('../packages/database-clients/dist/platform/client.js');
    platform = new Platform({ adapter: new PrismaPg({ connectionString: platformUrl }) });
    db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
    const service = new AttendanceService({ withSchoolClient: (id, fn) => fn(db) });
    const actor = crypto.randomUUID(),
      school = crypto.randomUUID();
    const make = (employeeNumber) =>
      db.staffMember.create({
        data: {
          employeeNumber,
          firstName: 'Fixture',
          lastName: 'Teacher',
          type: 'TEACHING',
          phone: '9000000000',
          designation: 'Teacher',
          dateOfJoining: new Date('2020-01-01'),
        },
      });
    const t = await make('T1'),
      other = await make('T2');
    const { SchoolAdminController } = api('./dist/schools/school-admin.controller.js');
    const { TeacherPortalService } = api('./dist/teacher-portal/teacher-portal.service.js');
    const manager = { withSchoolClient: (id, fn) => fn(db) };
    const controller = new SchoolAdminController(platform, null, manager);
    const portal = new TeacherPortalService(manager, service);
    await platform.school.create({
      data: {
        id: school,
        name: 'Test',
        slug: 'test',
        databaseName: 'test',
        databaseSecretRef: 'test',
        databaseServerRef: 'test',
      },
    });
    const role = await platform.schoolRole.create({
      data: { schoolId: school, code: 'TEACHER', displayName: 'Teacher' },
    });
    const identity = { firstName: 'Test', lastName: 'Teacher', email: 'teacher@example.test' };
    await platform.platformUser.create({ data: { ...identity, id: actor, passwordHash: 'fixture' } });
    await db.staffMember.update({ where: { id: t.id }, data: { email: identity.email } });
    const membership = await platform.schoolMembership.create({
      data: { schoolId: school, roleId: role.id, platformUserId: actor, status: 'ACTIVE' },
    });
    await assert.rejects(() => portal.teacherStaff(school, null, 'TEACHER'), { status: 403 });
    const request = { schoolUser: { id: actor, role: 'SCHOOL_ADMIN', schoolId: school } };
    const link = (teacherStaffId) =>
      controller.addMember({ ...identity, teacherStaffId, roleCode: 'TEACHER' }, request);
    await assert.rejects(() => link(other.id), { status: 409 });
    await link(t.id);
    const bound = await platform.schoolMembership.findUniqueOrThrow({ where: { id: membership.id } });
    assert.equal(bound.teacherStaffId, t.id);
    await db.staffMember.update({ where: { id: t.id }, data: { email: null } });
    await db.staffMember.update({ where: { id: other.id }, data: { email: identity.email } });
    await assert.rejects(() => link(other.id), { status: 409 });
    assert.equal((await portal.teacherStaff(school, bound.teacherStaffId, 'TEACHER')).id, t.id);
    console.log('PASS platform migration, legacy binding and reassigned email isolation');
    const gps = () => ({ lat: 26, lng: 80, accuracy: 10, timestamp: Date.now() });
    const self = (who = t) => service.selfAttendance(school, actor, who.id, true, gps());
    await db.schoolDatabaseMetadata.create({
      data: {
        schoolId: school,
        provisioningJobId: crypto.randomUUID(),
        schemaVersion: 'test',
        campusLat: 26,
        campusLng: 80,
      },
    });
    const today = new Date((await service.selfAttendance(school, actor, t.id, false)).date);
    await db.schoolCalendarEvent.create({
      data: { eventType: 'HOLIDAY', title: 'Holiday', startDate: today, endDate: today, createdBy: actor },
    });
    assert.equal((await service.selfAttendance(school, actor, t.id, false)).reason, 'closedDay');
    await assert.rejects(() => self(), { status: 403 });
    const grant = (who, minutes) => service.extend(school, actor, { staffMemberId: who.id, minutes });
    await grant(t, 15);
    await assert.rejects(() => self(other), { status: 403 });
    for (const fix of [
      undefined,
      { ...gps(), lat: 27 },
      { ...gps(), accuracy: 51 },
      { ...gps(), timestamp: Date.now() - 65000 },
    ])
      await assert.rejects(() => service.selfAttendance(school, actor, t.id, true, fix), { status: 403 });
    const [one, two] = await Promise.all([self(), self()]);
    assert.equal(one.record.status, 'PRESENT');
    assert.equal(+one.record.markedAt, +two.record.markedAt);
    assert.equal(await db.staffAttendance.count(), 1);
    const mark = (expectedMarkedAt) =>
      service.markStaff(school, actor, {
        date: one.date,
        records: [{ staffMemberId: t.id, status: 'ABSENT', expectedMarkedAt }],
      });
    await assert.rejects(() => mark(), { status: 409 });
    await mark(one.record.markedAt.toISOString());
    assert.equal((await self()).record.status, 'ABSENT');
    await grant(other, 15);
    await grant(other, 0);
    await assert.rejects(() => self(other), { status: 403 });
    await grant(other, 15);
    await db.staffLeaveRequest.create({
      data: {
        staffMemberId: other.id,
        status: 'APPROVED',
        fromDate: new Date(one.date),
        toDate: new Date(one.date),
        reason: 'fixture',
      },
    });
    await assert.rejects(() => self(other), { status: 403 });
    assert.equal(await db.schoolAuditLog.count({ where: { action: 'attendance.staff.self' } }), 1);
    const year = await db.academicYear.create({
      data: { name: 'Test', startDate: new Date('2020-01-01'), endDate: new Date('2090-12-31') },
    });
    const section = await db.section.create({ data: { name: 'A', schoolClass: { create: { name: '1' } } } });
    const scope = { academicYearId: year.id, sectionId: section.id };
    const student = await db.student.create({
      data: {
        firstName: 'Test',
        lastName: 'Student',
        admissionNumber: 'S1',
        dateOfBirth: new Date('2015-01-01'),
        gender: 'FEMALE',
      },
    });
    await db.studentEnrollment.create({ data: { ...scope, studentId: student.id } });
    const submit = (id, status = 'PRESENT', expectedMarkedAt, correctionReason) =>
      service.markStudents(
        school,
        actor,
        {
          ...scope,
          date: one.date,
          records: [{ studentId: student.id, status, expectedMarkedAt }],
          correctionReason,
        },
        id,
      );
    await assert.rejects(() => submit(t.id), { status: 403 });
    const assign = (staffMemberId) =>
      service.setRegisterOwner(school, actor, { ...scope, staffMemberId, room: '1' });
    await assert.rejects(() => assign(t.id), { status: 400 });
    for (const member of [t, other]) {
      const subject = await db.subject.create({
        data: { name: member.employeeNumber, code: member.employeeNumber },
      });
      await db.staffSubjectAssignment.create({
        data: { ...scope, staffMemberId: member.id, subjectId: subject.id },
      });
    }
    await assert.rejects(() => submit(t.id), { status: 403 });
    await assign(t.id);
    const roster = await service.studentRoster(school, { ...scope, date: one.date }, undefined, true);
    assert.equal(roster.teachers.length, 2);
    assert.equal(roster.canMark, false);
    assert.equal(roster.homeroom.staffMemberId, t.id);
    assert.equal((await service.studentRoster(school, { ...scope, date: one.date }, t.id)).canMark, true);
    await assert.rejects(() => submit(other.id), { status: 403 });
    await submit(t.id);
    await assert.rejects(() => submit(t.id), { status: 409 });
    const version = (await db.studentAttendance.findFirstOrThrow()).markedAt.toISOString();
    await assert.rejects(() => submit(t.id, 'LATE', version), { status: 400 });
    await submit(t.id, 'LATE', version, 'Arrived after roll call');
    await assert.rejects(() => submit(t.id, 'ABSENT', version, 'stale'), { status: 409 });
    assert.equal((await db.studentAttendance.findFirstOrThrow()).status, 'LATE');
    console.log(
      'PASS holiday, campus GPS, register ownership, stale student corrections, fresh migrations, closed window, teacher isolation, concurrent check-ins, audit, stale save, correction, revocation, leave',
    );
  } finally {
    await platform?.$disconnect();
    await db?.$disconnect();
    docker('rm', '-f', id);
  }
})().catch((e) => {
  console.log(
    e.name,
    e.code,
    e.status,
    e.stack
      ?.split('\n')
      .filter((x) => x.startsWith('    at'))
      .slice(0, 3),
    e.stderr?.toString().match(/P[0-9]{4}/g),
  );
  process.exitCode = 1;
});

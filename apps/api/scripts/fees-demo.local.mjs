import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';

import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as Platform } from '@smart-school/database-clients/platform';
import { PrismaClient as School } from '@smart-school/database-clients/school';
config({
  path: fileURLToPath(new URL('../../../.env', import.meta.url)),
  quiet: true,
});
const p = new URL(process.env.PLATFORM_DATABASE_URL),
  u = new URL(process.env.PLATFORM_DB_ADMIN_URL);
if (
  !process.argv.includes('--local-demo') ||
  process.env.NODE_ENV !== 'development' ||
  [p, u].some(
    (x) =>
      !['localhost', '127.0.0.1'].includes(x.hostname) || x.port !== '15432',
  ) ||
  p.pathname != '/smart_school_platform'
)
  throw Error('Verified local development only');
const db = new Platform({
  adapter: new PrismaPg({ connectionString: p.href }),
});
const dockerId = execFileSync('docker', [
  'exec',
  'smart-school-platform-db-1',
  'psql',
  '-U',
  'smart_school',
  '-d',
  'postgres',
  '-Atc',
  'select system_identifier from pg_control_system()',
])
  .toString()
  .trim();
async function verify(c) {
  if (
    (
      await c.$queryRaw`select system_identifier::text id from pg_control_system()`
    )[0].id !== dockerId
  )
    throw Error('Not local Docker');
}
await verify(db);
const schoolId = 'd47ba3ae-ca94-427d-9aa3-87fbc4bbeff2';
await db.schoolDomain.findFirstOrThrow({
  where: {
    schoolId,
    hostname: 'green-valley-school.localhost',
    verifiedAt: { not: null },
  },
});
u.pathname = '/ss_' + schoolId.replaceAll('-', '');
const c = new School({ adapter: new PrismaPg({ connectionString: u.href }) });
await verify(c);
await c.schoolDatabaseMetadata.findUniqueOrThrow({ where: { schoolId } });
const id = (k) =>
  createHash('sha256')
    .update(schoolId + ':transport-demo:' + k)
    .digest('hex')
    .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');
const createdBy = (
  await db.schoolMembership.findFirstOrThrow({
    where: { schoolId, role: { code: 'SCHOOL_ADMIN' }, status: 'ACTIVE' },
  })
).platformUserId;

const section = await c.section.findFirstOrThrow({
  where: { name: 'A', schoolClass: { name: '1' } },
});
const year = await c.academicYear.findFirstOrThrow({
  where: { name: '2026-2027' },
});
const start = year.startDate;
await c.$transaction(
  async (t) => {
    async function add(table, key, data) {
      const keyId = id(key);
      return t[table].upsert({
        where: { id: keyId },
        update: {},
        create: { id: keyId, ...data },
      });
    }

    for (const i of [1, 2]) {
      const k = 'feeBus' + i;
      const s = await add('staffMember', k + 'staff', {
        employeeNumber: 'F-DEMO-' + i,
        firstName: 'School',
        lastName: 'Driver ' + i,
        phone: '720000000' + i,
        type: 'NON_TEACHING',
        designation: 'Driver',
        dateOfJoining: start,
      });
      const driver = await add('transportDriver', k + 'driver', {
        staffId: s.id,
        firstName: s.firstName,
        lastName: s.lastName,
        phone: s.phone,
        employeeNumber: s.employeeNumber,
        licenseNumber: 'DEMO-FEE-LIC-' + i,
        licenseExpiresOn: new Date('2031-03-31'),
      });
      await add('transportVehicle', k, {
        assignedDriverId: driver.id,
        busNumber: 'BUS-0' + i,
        registrationNumber: 'UP32FV000' + i,
        name: 'Demo fee bus ' + i,
        vehicleType: 'BUS',
        capacity: 40,
      });
    }
    const names = [
      'Aarav Sharma',
      'Priya Singh',
      'Rahul Verma',
      'Neha Gupta',
      'Amit Kumar',
      'Meera Demo',
      'Kabir Demo',
      'Arun Demo',
      'Ritu Demo',
      'Anu Demo',
    ];
    for (const [i, name] of names.entries()) {
      const k = 'feePupil' + i;
      const [firstName, lastName] = name.split(' ');
      const { id: studentId } = await add('student', k, {
        firstName,
        lastName,
        admissionNumber: 'GVS' + (101 + i),
        dateOfBirth: new Date('2020-01-01'),
        gender: 'PREFER_NOT_TO_SAY',
        admittedAt: start,
      });
      await add('studentEnrollment', k + 'class', {
        studentId,
        academicYearId: year.id,
        sectionId: section.id,
        rollNumber: String(101 + i),
      });
      if (i < 2) {
        const { id: guardianId } = await add('guardian', 'feeDemoGuardian', {
          firstName: 'Family',
          lastName: 'Demo',
          phone: '7210000055',
        });
        await t.studentGuardian.upsert({
          where: { studentId_guardianId: { studentId, guardianId } },
          update: {},
          create: {
            studentId,
            guardianId,
            relationship: 'Guardian',
            isPrimary: true,
          },
        });
        await add('portalGuardianAccount', 'feeDemoPortal', {
          guardianId,
          platformUserId: id('parent'),
          linkedBy: createdBy,
        });
      }
    }
  },
  { timeout: 30000 },
);
await c.$disconnect();
await db.$disconnect();

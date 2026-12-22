import { createHash, randomBytes } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import argon2 from 'argon2';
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
const parent = id('parent'),
  role = await db.schoolRole.findFirstOrThrow({
    where: { schoolId, code: 'PARENT' },
  });
await db.platformUser.upsert({
  where: { id: parent },
  update: {},
  create: {
    id: parent,
    email: 'transport.parent@demo.invalid',
    firstName: 'Demo',
    lastName: 'Parent',
    passwordHash: await argon2.hash(randomBytes(36)),
    isActive: false,
  },
});
await db.schoolMembership.upsert({
  where: { id: id('parent-role') },
  update: {},
  create: {
    id: id('parent-role'),
    platformUserId: parent,
    schoolId,
    roleId: role.id,
    status: 'ACTIVE',
  },
});
await db.schoolModule.upsert({
  where: { schoolId_moduleCode: { schoolId, moduleCode: 'transport' } },
  update: { enabled: true },
  create: { schoolId, moduleCode: 'transport', enabled: true },
});
const date = (i) =>
  new Date(
    new Date(Date.now() + 19800000 + i * 86400000).toISOString().slice(0, 10),
  );
const year = await c.academicYear.findFirstOrThrow({
  where: { startDate: { lte: date(0) }, endDate: { gte: date(0) } },
});
const academicYearId = year.id,
  places = [
    'Gomti Nagar',
    'Indira Nagar',
    'Aliganj',
    'Hazratganj',
    'Vikas Nagar',
    'Jankipuram',
    'Alambagh',
    'Mahanagar',
  ];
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
    await add('schoolClass', 'class', { name: 'Transport Demo' });
    await add('section', 'section', { name: 'A', schoolClassId: id('class') });
    if (process.argv.includes('--simple')) {
      for (let i = 0; i < 4; i++) {
        await add('student', 'simple' + i, {
          admissionNumber: 'TR-SIMPLE-' + i,
          firstName: ['Aarav', 'Priya', 'Riya', 'Neha'][i],
          lastName: 'Demo',
          dateOfBirth: new Date('2015-02-13'),
          gender: 'PREFER_NOT_TO_SAY',
        });
        await add('studentEnrollment', 'simpleEnroll' + i, {
          studentId: id('simple' + i),
          academicYearId,
          sectionId: id('section'),
          rollNumber: String(301 + i),
        });
      }
      for (let i = 0; i < 5; i++) {
        const routeId = id('route' + i);
        const end = await t.transportStop.findUnique({
          where: { id: id('point' + i + 4) },
        });
        if (
          end?.name === 'School' &&
          end.sequence === 5 &&
          end.routeId === routeId &&
          !(await t.transportStop.count({ where: { routeId, sequence: 6 } }))
        ) {
          await t.transportStop.update({
            where: { id: end.id },
            data: { sequence: 6 },
          });
          await add('transportStop', 'demoExtra' + i, {
            routeId,
            sequence: 5,
            name: places[i] + ' 5',
            scheduledTime: '07:40',
            dropTime: '15:20',
            lat: 26.857 + i * 0.004,
            lng: 80.943 + i * 0.006,
          });
        }
      }
      return;
    }
    if (process.argv.includes('--qa-pupil')) {
      await add('student', 'qaPupil', {
        admissionNumber: 'TR-QA-PUPIL',
        firstName: 'Demo',
        lastName: 'Transport QA',
        dateOfBirth: new Date('2015-02-13'),
        gender: 'PREFER_NOT_TO_SAY',
      });
      await add('studentEnrollment', 'qaEnrollment', {
        studentId: id('qaPupil'),
        academicYearId,
        sectionId: id('section'),
      });
    }
    for (let i = 0; i < 38; i++) {
      const designation = i < 12 ? 'Driver' : i < 22 ? 'Conductor' : 'Support';
      const s = await add('staffMember', 'staff' + i, {
        employeeNumber: 'T-DEMO-' + i,
        firstName: designation,
        lastName: 'Demo ' + (i + 1),
        phone: String(7000000000 + i),
        type: 'NON_TEACHING',
        designation,
        dateOfJoining: date(-365),
      });
      if (i < 12)
        await add('transportDriver', 'driver' + i, {
          staffId: s.id,
          firstName: s.firstName,
          lastName: s.lastName,
          phone: s.phone,
          employeeNumber: s.employeeNumber,
          licenseNumber: 'FICTIONAL-DL-' + i,
          licenseExpiresOn: date(i === 1 ? 12 : 500),
        });
    }
    for (let i = 0; i < 10; i++) {
      const vehicleId = id('vehicle' + i);
      await add('transportVehicle', 'vehicle' + i, {
        assignedDriverId: i < 8 ? id('driver' + i) : undefined,
        busNumber: 'DEMO-BUS-' + (i + 1),
        registrationNumber: 'DEMO-BUS-' + (i + 1),
        name: 'School Bus ' + (i + 1),
        vehicleType: 'BUS',
        capacity: i === 0 ? 25 : 40,
        insuranceExpiry: date(i === 0 ? 10 : 200),
        status: i === 9 ? 'MAINTENANCE' : 'ACTIVE',
      });
      for (let j = 0; j < 5; j++)
        await add('fleetRecord', 'fuel' + i + '-' + j, {
          vehicleId,
          kind: 'FUEL',
          day: date(-20 + j * 4),
          label: 'Demo diesel',
          amount: 2700,
          quantity: 30,
          odometer: 1000 + j * 120,
          createdBy,
        });
      for (let j = 0; j < 2; j++)
        await add('fleetRecord', 'repair' + i + '-' + j, {
          vehicleId,
          kind: 'MAINTENANCE',
          day: date(-16 + j * 12),
          label: 'Demo service',
          amount: 1250,
          status: i === 9 && !j ? 'OPEN' : 'DONE',
          createdBy,
        });
      await add('fleetRecord', 'insurance' + i, {
        vehicleId,
        kind: 'DOCUMENT',
        day: date(-120),
        label: 'Demo insurance',
        amount: 0,
        expiry: date(i === 0 ? 10 : i === 9 ? -5 : 200),
        createdBy,
      });
      await add('fleetRecord', 'expense' + i, {
        vehicleId,
        kind: 'EXPENSE',
        day: date(-2),
        label: 'Demo parking',
        amount: 300,
        createdBy,
      });
      if (i >= 8) continue;
      const routeId = id('route' + i);
      await add('transportRoute', 'route' + i, {
        name: places[i],
        code: 'R00' + (i + 1),
        vehicleId,
        driverId: id('driver' + i),
        conductorId: id('staff' + (i + 12)),
        monthlyFee: 2000 - i * 100,
        distanceKm: 18 + i,
        minutes: 65,
        createdBy,
      });
      for (let j = 0; j < 5; j++)
        await add('transportStop', 'point' + i + j, {
          routeId,
          sequence: j + 1,
          name: j === 4 ? 'School' : places[i] + ' ' + (j + 1),
          scheduledTime: ['06:45', '07:00', '07:15', '07:30', '07:50'][j],
          dropTime: ['16:15', '16:00', '15:45', '15:30', '15:10'][j],
          monthlyFee: 2000 - j * 200,
          lat: 26.85 + i * 0.004 + j * 0.002,
          lng: 80.95 + i * 0.006 - j * 0.002,
        });
      const passengers = [];
      for (let j = 0; j < 25; j++) {
        const k = i * 25 + j,
          studentId = id('student' + k);
        await add('student', 'student' + k, {
          admissionNumber: 'TR-DEMO-' + k,
          firstName: ['Aarav', 'Isha', 'Neha', 'Ravi'][j % 4],
          lastName: 'Demo ' + k,
          dateOfBirth: new Date('2015-02-13'),
          gender: 'PREFER_NOT_TO_SAY',
        });
        await add('studentEnrollment', 'enrollment' + k, {
          studentId,
          academicYearId,
          sectionId: id('section'),
        });
        await add('studentTransportAllocation', 'allocation' + k, {
          studentId,
          routeId,
          academicYearId,
          pickupStopId: id('point' + i + (j % 4)),
          dropoffStopId: id('point' + i + 4),
          createdBy,
          startDate: date(-30),
        });
        passengers.push({
          studentId,
          sequence: (j % 4) + 1,
          stop: places[i] + ' ' + ((j % 4) + 1),
        });
        if (k < 20) {
          const guardianId = id('guardian' + k);
          await add('guardian', 'guardian' + k, {
            firstName: 'Demo',
            lastName: 'Guardian ' + k,
            phone: String(7100000000 + k),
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
          if (!k)
            await add('portalGuardianAccount', 'portal', {
              guardianId,
              platformUserId: parent,
              linkedBy: createdBy,
            });
          await t.rideRequest.upsert({
            where: { id: id('request' + k) },
            update: { studentId: id('student0') },
            create: {
              id: id('request' + k),
              studentId: id('student0'),
              kind: 'CHANGE_PICKUP',
              message: 'Demo request ' + k,
              createdBy: parent,
            },
          });
        }
      }
      for (let j = 0; j < 15; j++)
        if (1 + (j % 7) === i) {
          const staffId = id('staff' + (22 + j));
          await add('staffRide', 'ride' + j, {
            staffId,
            yearId: academicYearId,
            routeId,
            stopId: id('point' + i + 1),
            startDate: date(-30),
            createdBy,
          });
          passengers.push({ staffId, sequence: 2, stop: places[i] + ' 2' });
        }
      for (let j = 1; j <= 30; j++) {
        const day = date(-j),
          startedAt = new Date(+day + 4500000),
          endedAt = new Date(+startedAt + 3600000);
        await add('transportTrip', 'trip' + i + day.toISOString(), {
          day,
          start: '06:45',
          end: '07:50',
          direction: 'PICKUP',
          routeId,
          vehicleId,
          driverId: id('driver' + i),
          conductorId: id('staff' + (12 + i)),
          createdBy,
          status: 'COMPLETED',
          startedAt,
          endedAt,
          riders: {
            create: passengers.map((x, k) => ({
              ...x,
              status: k === j % 25 ? 'ABSENT' : 'DROPPED',
              recordedBy: createdBy,
              ...(k === j % 25
                ? {}
                : { boardedAt: startedAt, droppedAt: endedAt }),
            })),
          },
        });
      }
    }
  },
  { timeout: 120000 },
);
if (process.argv.includes('--crew')) {
  for (const moduleCode of [
    'transport-gps',
    'transport-parent',
    'transport-alerts',
    'transport-replay',
    'transport-road',
    'transport-optimize',
  ]) {
    await db.schoolModule.upsert({
      where: { schoolId_moduleCode: { schoolId, moduleCode } },
      create: { schoolId, moduleCode, enabled: true },
      update: { enabled: true },
    });
  }
  for (const [code, k] of [
    ['DRIVER', 0],
    ['HELPER', 12],
    ['PARENT', null],
  ]) {
    const role = await db.schoolRole.upsert({
      where: { schoolId_code: { schoolId, code } },
      update: {},
      create: { schoolId, code, displayName: code },
    });
    const email = 'transport.' + code.toLowerCase() + '@demo.invalid';
    const userId = k === null ? parent : id('role' + code);
    const user = await db.platformUser.upsert({
      where: { id: userId },
      update: {},
      create: {
        id: userId,
        email,
        firstName: 'Demo',
        lastName: code,
        passwordHash: await argon2.hash(randomBytes(36)),
        isActive: false,
      },
    });
    if (user.email !== email || user.isActive)
      throw Error('Unexpected active account');
    if (k !== null) {
      await db.schoolMembership.upsert({
        where: { id: id('member' + code) },
        update: {},
        create: {
          id: id('member' + code),
          platformUserId: userId,
          schoolId,
          roleId: role.id,
          status: 'ACTIVE',
        },
      });
      await c.staffMember.update({
        where: {
          id: id('staff' + k),
          OR: [{ transportUserId: null }, { transportUserId: userId }],
        },
        data: { transportUserId: userId },
      });
    }
  }
}
console.log('Green Valley demo ready');
await c.$disconnect();
await db.$disconnect();

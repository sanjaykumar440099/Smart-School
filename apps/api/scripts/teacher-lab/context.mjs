import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient as Platform } from '@smart-school/database-clients/platform';
import { PrismaClient as School } from '@smart-school/database-clients/school';
import { createSecretStore } from '@smart-school/secret-store';
import { Client } from 'pg';

process.chdir(fileURLToPath(new URL('../../../../apps/worker/', import.meta.url)));
config({ path: '../../.env', quiet: true });
assert(
  process.argv.includes('--local-test') && ['test', 'development', undefined].includes(process.env.NODE_ENV),
  'Local development only',
);
assert(!process.env.SECRET_STORE_DRIVER || process.env.SECRET_STORE_DRIVER === 'local');
const sunrise = /[\\/](seed-|verify-|audit-)?sunrise\.mjs$/.test(process.argv[1]);
export const slug = sunrise ? 'sunrise-public-school' : 'teacher-lab',
  host = slug + '.localhost',
  marker = sunrise ? 'sunrise-timetable-v1' : 'ionic-teacher-lab-v1';
export const id = (key) =>
  createHash('sha256')
    .update(marker + ':' + key)
    .digest('hex')
    .replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');
export const schoolId = id('school'),
  databaseName = 'ss_' + schoolId.replaceAll('-', ''),
  jobId = id('job'),
  secretRef = 'local-secret://school/' + schoolId;
export const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
export const dayKey = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date());
export const date = (n) => new Date(Date.parse(dayKey) + n * 86400000);
export const iso = (d) => d.toISOString().slice(0, 10);
export const modules = [
  'staff',
  'attendance',
  'learning',
  'communications',
  'examinations',
  'portal',
  'dashboard',
  'admissions',
];
export const perms = {
  TEACHER: [
    'teacher:portal:read',
    'teacher:attendance:manage',
    'teacher:learning:manage',
    'teacher:exams:manage',
  ],
  PARENT: ['portal:read'],
  ...(sunrise ? { SCHOOL_ADMIN: ['staff:manage'] } : {}),
};
const checkUrl = (url, name) => {
  const u = new URL(url);
  u.searchParams.delete('schema');
  assert(
    ['localhost', '127.0.0.1'].includes(u.hostname) &&
      u.port === '15432' &&
      u.pathname === '/' + name &&
      !u.search,
    'Unexpected database target',
  );
};
checkUrl(process.env.PLATFORM_DATABASE_URL, 'smart_school_platform');
checkUrl(process.env.PLATFORM_DB_ADMIN_URL, 'postgres');
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();
assert.equal(docker('port', 'smart-school-platform-db-1', '5432/tcp'), '127.0.0.1:15432');
const cluster = docker(
  'exec',
  'smart-school-platform-db-1',
  'psql',
  '-U',
  'smart_school',
  '-d',
  'smart_school_platform',
  '-Atc',
  'select system_identifier from pg_control_system()',
);
async function verifyCluster(url) {
  const pg = new Client({ connectionString: url });
  await pg.connect();
  try {
    assert.equal(
      (await pg.query('select system_identifier::text as cluster from pg_control_system()')).rows[0].cluster,
      cluster,
    );
  } finally {
    await pg.end();
  }
}
await verifyCluster(process.env.PLATFORM_DATABASE_URL);
await verifyCluster(process.env.PLATFORM_DB_ADMIN_URL);
export const db = new Platform({
  adapter: new PrismaPg({ connectionString: process.env.PLATFORM_DATABASE_URL }),
});
export const store = createSecretStore();
export async function tenant() {
  const school = await db.school.findUniqueOrThrow({ where: { id: schoolId }, include: { domains: true } });
  assert(
    school.slug === slug &&
      school.databaseName === databaseName &&
      school.databaseSecretRef === secretRef &&
      school.status === 'ACTIVE' &&
      school.onboardingProfile?.seed === marker &&
      school.domains.length === 1 &&
      school.domains[0].hostname === host &&
      school.domains[0].verifiedAt,
  );
  const { connectionString } = await store.get(secretRef);
  checkUrl(connectionString, databaseName);
  const client = new School({ adapter: new PrismaPg({ connectionString }) });
  await client.schoolDatabaseMetadata.findFirstOrThrow({ where: { schoolId, provisioningJobId: jobId } });
  return client;
}
export async function provision() {
  let school = await db.school.findUnique({ where: { id: schoolId } });
  if (!school) {
    const admin = new Client({ connectionString: process.env.PLATFORM_DB_ADMIN_URL });
    await admin.connect();
    try {
      assert.equal(
        (
          await admin.query(
            'select 1 from pg_database where datname=$1 union all select 1 from pg_roles where rolname=$2',
            [databaseName, 'ss_app_' + schoolId.replaceAll('-', '').slice(0, 24)],
          )
        ).rowCount,
        0,
        'Target already exists',
      );
    } finally {
      await admin.end();
    }
    for (const ref of [secretRef, secretRef + ':pending'])
      await assert.rejects(store.get(ref), { code: 'NOT_FOUND' });
    school = await db.$transaction(async (tx) => {
      const school = await tx.school.create({
        data: {
          id: schoolId,
          slug,
          name: sunrise ? 'Sunrise Public School' : 'Sahyadri Public School',
          databaseName,
          databaseSecretRef: secretRef,
          databaseServerRef: 'local-postgres',
          onboardingProfile: { seed: marker },
        },
      });
      await tx.schoolDomain.create({
        data: { id: id('domain'), schoolId, hostname: host, isPrimary: true, verifiedAt: new Date() },
      });
      await tx.schoolBranding.create({ data: { schoolId, browserTitle: school.name } });
      await tx.schoolModule.createMany({
        data: modules.map((moduleCode) => ({ schoolId, moduleCode, enabled: true })),
      });
      for (const [code, codes] of Object.entries(perms)) {
        const roleId = id(code);
        await tx.schoolRole.create({
          data: {
            id: roleId,
            schoolId,
            code,
            displayName:
              code === 'TEACHER' ? 'Teacher' : code === 'SCHOOL_ADMIN' ? 'Timetable administrator' : 'Parent',
            isSystem: true,
          },
        });
        for (const key of codes) {
          const permission = await tx.permission.findUniqueOrThrow({ where: { code: 'school:' + key } });
          await tx.rolePermission.create({ data: { roleId, permissionId: permission.id } });
        }
      }
      await tx.provisioningJob.create({
        data: {
          id: jobId,
          schoolId,
          idempotencyKey: marker,
          status: 'RUNNING',
          startedAt: new Date(),
          heartbeatAt: new Date(),
        },
      });
      return school;
    });
  }
  assert(
    school.onboardingProfile?.seed === marker &&
      school.slug === slug &&
      school.databaseName === databaseName &&
      school.databaseSecretRef === secretRef,
  );
  if (school.status === 'PROVISIONING') {
    const { DatabaseProvisionerService } =
      await import('../../../worker/dist/provisioning/database-provisioner.service.js');
    await new DatabaseProvisionerService(db).provision(school, jobId);
  }
  return tenant();
}

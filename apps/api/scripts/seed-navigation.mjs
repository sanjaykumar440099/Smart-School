import { db, id } from './teacher-lab/context.mjs';
import { DatabaseProvisionerService } from '../../worker/dist/provisioning/database-provisioner.service.js';
import { randomBytes } from 'node:crypto';
import { homedir } from 'node:os';
import { existsSync, writeFileSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import argon2 from 'argon2';
const path = homedir() + '/.smart-school-navigation-local.json';
const roles = {
  SCHOOL_ADMIN: ['*'],
  PRINCIPAL: [
    'dashboard:read',
    'students:read',
    'attendance:read',
    'staff:read',
    'exams:read',
  ],
  ACCOUNTANT: ['dashboard:read', 'fees:read', 'billing:read'],
  RECEPTIONIST: ['dashboard:read', 'students:read'],
  EXAM_CONTROLLER: ['dashboard:read', 'exams:read', 'exams:manage'],
};
if (!existsSync(path))
  writeFileSync(
    path,
    JSON.stringify(
      Object.fromEntries(
        Object.keys(roles).map((code) => [
          code,
          {
            email: 'navigation-' + code.toLowerCase() + '@example.test',
            password: randomBytes(20).toString('hex') + 'aA9!',
          },
        ]),
      ),
      null,
      2,
    ),
    { flag: 'wx', mode: 0o600 },
  );
const credentials = JSON.parse(readFileSync(path)),
  perms = await db.permission.findMany(),
  modules = await db.platformModule.findMany();
try {
  for (const [i, code] of ['BASIC', 'STANDARD', 'PREMIUM'].entries()) {
    const slug = 'navigation-' + String.fromCharCode(97 + i),
      seed = 'navigation-lab-v1-' + slug,
      schoolId = id(seed),
      jobId = id(seed + 'job'),
      plan = await db.subscriptionPlan.findUniqueOrThrow({ where: { code } });
    const existing = await db.school.findUnique({ where: { id: schoolId } });
    if (existing) assert.equal(existing.onboardingProfile?.seed, seed);
    const school =
      existing ||
      (await db.school.create({
        data: {
          id: schoolId,
          name: 'Navigation Lab ' + String.fromCharCode(65 + i),
          slug,
          databaseName: 'ss_' + schoolId.replaceAll('-', ''),
          databaseServerRef: 'local-postgres',
          databaseSecretRef: 'local-secret://school/' + schoolId,
          onboardingProfile: { seed },
          branding: { create: { browserTitle: slug, primaryColor: '#354bc5' } },
          domains: {
            create: {
              hostname: slug + '.localhost',
              isPrimary: true,
              verifiedAt: new Date(),
            },
          },
          provisioningJobs: {
            create: {
              id: jobId,
              idempotencyKey: seed,
              status: 'RUNNING',
              startedAt: new Date(),
              heartbeatAt: new Date(),
            },
          },
        },
      }));
    if (school.status === 'PROVISIONING')
      await new DatabaseProvisionerService(db).provision(school, jobId);
    await db.schoolModule.createMany({
      data: modules.map((m) => ({
        schoolId,
        moduleCode: m.code,
        enabled:
          i !== 0 ||
          [
            'dashboard',
            'admissions',
            'staff',
            'attendance',
            'analytics',
          ].includes(m.code),
      })),
      skipDuplicates: true,
    });
    await db.schoolSubscription.upsert({
      where: { schoolId },
      create: {
        schoolId,
        planId: plan.id,
        status: 'ACTIVE',
        startsAt: new Date(),
      },
      update: {},
    });
    for (const [role, grants] of Object.entries(roles)) {
      const roleId = id(seed + role),
        platformUserId = id('nav-local-' + role),
        { email, password } = credentials[role];
      const u = await db.platformUser.upsert({
        where: { id: platformUserId },
        create: {
          id: platformUserId,
          email,
          firstName: 'Demo',
          lastName: role,
          passwordHash: await argon2.hash(password),
        },
        update: {},
      });
      assert(
        u.email === email &&
          !u.platformRole &&
          (await argon2.verify(u.passwordHash, password)),
      );
      await db.schoolRole.upsert({
        where: { id: roleId },
        create: {
          id: roleId,
          schoolId,
          code: role,
          displayName: role.replaceAll('_', ' '),
        },
        update: {},
      });
      await db.rolePermission.createMany({
        data: perms
          .filter((p) =>
            grants.includes('*')
              ? !/^school:(teacher|portal):/.test(p.code)
              : grants.includes(p.code.slice(7)),
          )
          .map((p) => ({ roleId, permissionId: p.id })),
        skipDuplicates: true,
      });
      await db.schoolMembership.createMany({
        data: [{ schoolId, platformUserId, roleId, status: 'ACTIVE' }],
        skipDuplicates: true,
      });
    }
    console.log(slug, code);
  }
} finally {
  await db.$disconnect();
}

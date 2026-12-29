import { db, id, store } from './teacher-lab/context.mjs';
import { starters, starter } from './starter-layouts.mjs';
import { fixture, key, pdf } from './builder-content.mjs';
import { photo } from './builder-photos.mjs';
import { validate } from '../dist/website/content.js';
import { DatabaseProvisionerService } from '../../worker/dist/provisioning/database-provisioner.service.js';
import assert from 'node:assert/strict';
import { homedir } from 'node:os';
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
const file = homedir() + '/.smart-school-builder-local.json';
if (!existsSync(file))
  writeFileSync(
    file,
    JSON.stringify({
      admin: randomBytes(18).toString('base64url') + 'aA5!',
      school: randomBytes(18).toString('base64url') + 'aA5!',
    }),
    { mode: 0o600, flag: 'wx' },
  );
const secrets = JSON.parse(readFileSync(file));
async function account(role, slug) {
  const email = role === 'admin' ? 'builder-admin@example.test' : slug + '-admin@example.test';
  // Keep the original Green Valley identity referenced by seed-results.
  const uid = id('builder-local-' + role + (slug && slug !== 'greenvalley' ? '-' + slug : ''));
  const user = await db.platformUser.upsert({
    where: { email },
    create: {
      id: uid,
      email,
      platformRole: role === 'admin' ? 'SUPER_ADMIN' : null,
      firstName: 'Builder',
      lastName: 'Demo',
      passwordHash: await argon2.hash(secrets[role]),
    },
    update: {},
  });
  assert(
    user.id === uid && (await argon2.verify(user.passwordHash, secrets[role])),
  );
  return uid;
}
const actor = await account('admin');
const samples = process.argv.includes('--cinematic-lab') ? [
  ['Cedar Hill Academy', 'cinematic-lab', '#0b3541'],
] : [
  ['Green Valley School', 'greenvalley', '#0b5947'],
  ['Sunrise Public School', 'sunrise', '#173b70'],
  ['Little Stars School', 'littlestars', '#7337ac'],
  ['Delhi Smart Academy', 'delhismart', '#2439a3'],
  ['Green Earth Academy', 'greenearth', '#295832'],
];
const photos = await Promise.all(
  [0, ...Array.from({ length: 34 }, (_, i) => i + 2)].map(photo),
);
try {
  for (const [i, [name, slug, primary]] of samples.entries()) {
    const owner = await account('school', slug);
    const marker = 'builder-lab-v1-' + slug,
      schoolId = id(marker),
      jobId = id(marker + 'job'),
      roleId = id(marker + 'role'),
      databaseName = 'ss_' + schoolId.replaceAll('-', '');
    const content = fixture(i, name, schoolId);
    Object.assign(content.settings, {
      primary,
      footerColor: primary,
      accent: ['#f8c664', '#ffb64a', '#ffd65c', '#7fefce', '#ffc652'][i],
      headingFont: i === 2 || i === 3 ? 'Poppins' : 'Georgia',
      radius: i === 2 ? '28' : '8',
      columns: i === 2 ? '4' : '3',
    });
    content.lists.menus
      .filter((x) => x.url === '#academics')
      .forEach((x) => {
        delete x.url;
        x.page = 'pages-2';
      });
    for (const m of content.lists.menus)
      if (m.url === '#contact') m.url = '#enquire';
    validate(content);
    const layout = await db.webLayout.upsert({
      where: { id: id(marker + 'layout') },
      create: {
        id: id(marker + 'layout'),
        name: slug === 'cinematic-lab' ? 'Cedar Hill baseline' : starters[i][0],
        versions: { create: { design: starter(i), actor, revision: 1 } },
      },
      update: {},
      include: { versions: { where: { revision: 1 } } },
    });
    const version = layout.versions[0];
    let school = await db.school.findUnique({ where: { id: schoolId } });
    if (!school) {
      await assert.rejects(store.get('local-secret://school/' + schoolId), {
        code: 'NOT_FOUND',
      });
      school = await db.$transaction(async (tx) => {
        const s = await tx.school.create({
          data: {
            id: schoolId,
            name,
            slug,
            databaseName,
            databaseServerRef: 'local-postgres',
            databaseSecretRef: 'local-secret://school/' + schoolId,
            onboardingProfile: { seed: marker },
            branding: { create: { browserTitle: name, primaryColor: primary } },
            domains: {
              create: {
                hostname: slug + '.localhost',
                isPrimary: true,
                verifiedAt: new Date(),
              },
            },
            roles: {
              create: {
                id: roleId,
                code: 'SCHOOL_ADMIN',
                displayName: 'School Admin',
                isSystem: true,
              },
            },
            provisioningJobs: {
              create: {
                id: jobId,
                idempotencyKey: marker,
                status: 'RUNNING',
                startedAt: new Date(),
                heartbeatAt: new Date(),
              },
            },
          },
        });
        await tx.schoolMembership.create({
          data: { schoolId, roleId, platformUserId: owner, status: 'ACTIVE' },
        });
        return s;
      });
    }
    assert(
      school.slug === slug &&
        school.onboardingProfile?.seed === marker &&
        school.databaseName === databaseName,
    );
    const permission = await db.permission.findUniqueOrThrow({
      where: { code: 'school:dashboard:read' },
    });
    await db.rolePermission.createMany({
      data: [{ roleId, permissionId: permission.id }],
      skipDuplicates: true,
    });
    if (school.status === 'PROVISIONING')
      await new DatabaseProvisionerService(db).provision(school, jobId);
    if (await db.website.findUnique({ where: { schoolId } })) {
      console.log('Preserved', slug);
      continue;
    }
    const files = Array.from({ length: 40 }, (_, j) => ({
      id: key(schoolId + 'media' + j),
      schoolId,
      mime: j < 35 ? 'image/webp' : 'application/pdf',
      data:
        j < 35
          ? photos[(j + [0, 3, 30, 31, 4][i]) % 35]
          : pdf(name + ' - ' + content.lists.downloads[j - 35].title),
    }));
    await db.$transaction(
      async (tx) => {
        await tx.website.create({
          data: {
            schoolId,
            draft: content,
            live: content,
            draftDesign: version.design,
            liveDesign: version.design,
            liveTemplate: 'components',
            publishedAt: new Date(),
            revision: 2,
            pending: false,
            designHistory: { create: { actor, versionId: version.id } },
            versions: {
              create: {
                revision: 1,
                actor,
                content,
                design: version.design,
                template: 'components',
              },
            },
          },
        });
        for (const data of files)
          await tx.websiteAsset.create({ data, select: { id: true } });
        await tx.websiteEnquiry.createMany({
          data: content.lists.faculty.map((r, j) => ({
            schoolId,
            kind: j % 2 ? 'contact' : 'admission',
            name: r.title,
            email: 'visitor' + j + '@example.test',
            phone: '900000000' + j,
            message: 'Please share details for Class ' + (j + 1) + '.',
          })),
        });
      },
      { timeout: 40000 },
    );
    console.log('Created', slug);
  }
} finally {
  await db.$disconnect();
}

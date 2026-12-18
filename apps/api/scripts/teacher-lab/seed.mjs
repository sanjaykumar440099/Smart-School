import assert from 'node:assert/strict';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, renameSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import argon2 from 'argon2';
import { db, schoolId, id, provision, tenant, dayKey, marker } from './context.mjs';
import { fixtures, names, uid } from './fixtures.mjs';
const cleanup = process.argv.includes('--cleanup');
const file = join(homedir(), '.' + marker + '.json');
const state = existsSync(file)
  ? JSON.parse(readFileSync(file, 'utf8'))
  : { schoolId, hashes: {}, secondary: randomBytes(18).toString('base64url') };
assert.equal(state.schoolId, schoolId);
const password = process.env.TEACHER_LAB_PASSWORD;
assert(password?.length >= 8, 'Set TEACHER_LAB_PASSWORD in the local process');
const school = cleanup ? await tenant() : await provision();
const data = fixtures();
const people = names.concat(
  data.guardian.slice(280, 300).map(({ firstName, lastName, email }) => ({ firstName, lastName, email })),
);
const users = people.map((p, i) => ({ ...p, id: uid(i) }));
const memberships = users.map(({ id: platformUserId }, i) => ({
  id: id('member' + i),
  schoolId,
  platformUserId,
  roleId: id(i < 10 ? 'TEACHER' : 'PARENT'),
  status: 'ACTIVE',
}));
const current = await db.platformUser.findMany({
  where: { OR: [{ id: { in: users.map((u) => u.id) } }, { email: { in: users.map((u) => u.email) } }] },
  include: { memberships: true },
});
for (const existing of current) {
  // The timetable lab may share Rahul's login. Never remove a shared account.
  const membership = existing.memberships.find((m) => m.schoolId === schoolId);
  const index = users.findIndex((u) => u.id === existing.id && u.email === existing.email);
  assert(
    index >= 0 &&
      !existing.platformRole &&
      (!cleanup || existing.memberships.length === 1) &&
      membership?.id === memberships[index].id,
    'Account collision',
  );
  assert(
    existing.firstName === users[index].firstName &&
      existing.lastName === users[index].lastName &&
      existing.isActive &&
      !existing.mfaEnabled &&
      membership.roleId === memberships[index].roleId,
    'Account has been edited',
  );
  if (index < 10)
    assert(
      await argon2.verify(existing.passwordHash, index === 0 ? password : state.secondary),
      'Password differs. Refusing to reset an existing account.',
    );
}
const key = (r) => r.id ?? r.studentId + '/' + r.guardianId;
const digest = (r) => createHash('sha256').update(JSON.stringify(r)).digest('hex');
const save = () => {
  writeFileSync(file + '.new', JSON.stringify(state), { mode: 0o600 });
  renameSync(file + '.new', file);
};
const opts = { timeout: 120000, maxWait: 15000, isolationLevel: 'Serializable' };
if (cleanup) {
  assert(
    process.argv.includes('--confirm-teacher-lab') && state.day,
    'Specify --confirm-teacher-lab after reviewing the local ownership manifest',
  );
  // Reject untracked rows anywhere in the school, including children with cascade constraints.
  await school.$transaction(async (tx) => {
    const tables = await tx.$queryRawUnsafe("SELECT tablename FROM pg_tables WHERE schemaname='public'");
    for (const { tablename } of tables) {
      if (['_prisma_migrations', 'SchoolDatabaseMetadata', 'SchoolAuditLog'].includes(tablename)) continue;
      const model = tablename[0].toLowerCase() + tablename.slice(1);
      if (!data[model]) {
        assert.match(tablename, /^[A-Za-z0-9_]+$/);
        const [result] = await tx.$queryRawUnsafe('SELECT count(*)::int AS n FROM "' + tablename + '"');
        assert.equal(result.n, 0, 'Non-seed records in ' + tablename);
        continue;
      }
      const rows = await tx[model].findMany();
      assert(
        rows.every((r) => state.hashes[model]?.[key(r)] === digest(r)),
        'Edited or non-seed rows in ' + model,
      );
    }
    for (const model of Object.keys(data).reverse()) {
      const ids = Object.keys(state.hashes[model] ?? {});
      if (model === 'studentGuardian')
        await tx.studentGuardian.deleteMany({
          where: {
            OR: ids.map((k) => {
              const [studentId, guardianId] = k.split('/');
              return { studentId, guardianId };
            }),
          },
        });
      else await tx[model].deleteMany({ where: { id: { in: ids } } });
    }
  }, opts);
  await db.$transaction(async (tx) => {
    for (const u of current) {
      const count = await tx.schoolMembership.count({ where: { platformUserId: u.id } });
      assert.equal(count, 1);
      await tx.schoolMembership.delete({ where: { id: u.memberships[0].id } });
      await tx.platformUser.delete({ where: { id: u.id } });
    }
  }, opts);
  state.hashes = {};
  state.day = null;
  save();
  console.log('Removed generated fixtures. Tenant infrastructure and audit history retained.');
} else {
  if (state.day)
    assert(
      await school.academicYear.findUnique({ where: { id: data.academicYear[0].id } }),
      'Clean the previous academic year before rolling into a new year',
    );
  if (!state.day && (await school.student.count()))
    throw Error('Missing original ownership manifest. Refusing to adopt records.');
  if (!existsSync(file)) save();
  const fresh = users.filter((u) => !current.some((c) => c.id === u.id));
  for (const u of fresh) {
    const index = users.indexOf(u);
    u.passwordHash = await argon2.hash(
      index === 0 ? password : index < 10 ? state.secondary : randomBytes(32).toString('base64url'),
      { type: argon2.argon2id },
    );
  }
  await db.$transaction(async (tx) => {
    if (fresh.length) {
      await tx.platformUser.createMany({ data: fresh });
      await tx.schoolMembership.createMany({
        data: memberships.filter((m) => fresh.some((u) => u.id === m.platformUserId)),
      });
    }
  }, opts);
  const counts = {};
  await school.$transaction(async (tx) => {
    for (const [model, rows] of Object.entries(data)) {
      const existing = await tx[model].findMany();
      const byKey = new Map(existing.map((r) => [key(r), r]));
      const hashes = (state.hashes[model] ??= {});
      const additions = rows.filter((r) => !byKey.has(key(r)));
      for (let i = 0; i < additions.length; i += 500)
        await tx[model].createMany({ data: additions.slice(i, i + 500) });
      const owned = new Set(additions.map(key));
      if (state.day && state.day !== dayKey) {
        const moving = [
          'learningTask',
          'learningSubmission',
          'schoolCalendarEvent',
          'examination',
          'examSchedule',
          'examinationMark',
          'schoolAnnouncement',
          'schoolNotification',
          'studentLeaveRequest',
        ];
        if (moving.includes(model))
          for (const row of rows) {
            const prev = byKey.get(key(row));
            if (!prev || hashes[key(row)] !== digest(prev)) continue;
            const dates = Object.fromEntries(Object.entries(row).filter(([, v]) => v instanceof Date));
            if (Object.keys(dates).length) {
              await tx[model].update({ where: { id: row.id }, data: dates });
              owned.add(key(row));
            }
          }
      }
      const after = await tx[model].findMany();
      for (const record of after) if (owned.has(key(record))) hashes[key(record)] = digest(record);
      counts[model] = { inserted: additions.length, total: after.length };
    }
  }, opts);
  state.day = dayKey;
  save();
  console.log('New platform accounts and memberships:', fresh.length);
  console.table(counts);
  console.log('Verified local fixture manifest:', file);
}
await Promise.all([db.$disconnect(), school.$disconnect()]);

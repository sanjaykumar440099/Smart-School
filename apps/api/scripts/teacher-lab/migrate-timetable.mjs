import { db, tenant, store, secretRef } from './context.mjs';
import { execFileSync } from 'node:child_process';
const school = await tenant();
const { connectionString } = await store.get(secretRef);
execFileSync(
  process.execPath,
  ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--config', 'prisma.school.config.ts'],
  { cwd: '../..', stdio: 'inherit', env: { ...process.env, SCHOOL_DATABASE_URL: connectionString } },
);
await Promise.all([db.$disconnect(), school.$disconnect()]);

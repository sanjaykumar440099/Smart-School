import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@smart-school/database-clients/platform';
import { LocalEncryptedSecretStore } from '@smart-school/secret-store';

const scriptDirectory = fileURLToPath(new URL('.', import.meta.url));
const projectRoot = resolve(scriptDirectory, '../../..');
config({ path: resolve(projectRoot, '.env') });

const platformUrl = process.env.PLATFORM_DATABASE_URL;
if (!platformUrl) throw new Error('PLATFORM_DATABASE_URL is required in the root .env file.');

const prismaCli = resolve(projectRoot, 'node_modules/prisma/build/index.js');
const platform = new PrismaClient({ adapter: new PrismaPg({ connectionString: platformUrl }) });
const secrets = new LocalEncryptedSecretStore();

async function deploySchoolSchema(connectionString) {
  await new Promise((resolvePromise, reject) => {
    const child = spawn(process.execPath, [prismaCli, 'migrate', 'deploy', '--config', 'prisma.school.config.ts'], {
      cwd: projectRoot,
      env: { ...process.env, SCHOOL_DATABASE_URL: connectionString },
      stdio: 'inherit',
      windowsHide: true,
    });
    child.once('error', reject);
    child.once('close', (code) => {
      if (code === 0) resolvePromise();
      else reject(new Error(`School migration exited with code ${String(code)}.`));
    });
  });
}

try {
  await platform.$connect();
  const schools = await platform.school.findMany({
    where: { status: 'ACTIVE' },
    select: { id: true, databaseName: true, databaseSecretRef: true },
    orderBy: { createdAt: 'asc' },
  });
  if (!schools.length) {
    console.log('No active tenant databases need migration.');
  }
  for (const school of schools) {
    const credentials = await secrets.get(school.databaseSecretRef);
    console.log(`Applying school migrations: ${school.databaseName} (${school.id})`);
    await deploySchoolSchema(credentials.connectionString);
  }
  console.log(`School database migrations completed for ${schools.length} active tenant${schools.length === 1 ? '' : 's'}.`);
} finally {
  await platform.$disconnect();
}

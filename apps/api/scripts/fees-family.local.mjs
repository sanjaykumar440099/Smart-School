import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { resolve, sep } from 'node:path';
import { existsSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';

import argon2 from 'argon2';
import assert from 'node:assert/strict';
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

const role = await db.schoolRole.findFirstOrThrow({
  where: { schoolId, code: 'PARENT' },
});
const password = randomBytes(25).toString('hex') + 'Av!';
const email = 'family-qa-' + Date.now() + '@demo.invalid';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
page.setDefaultTimeout(60000);
page.on('requestfailed', (r) =>
  console.log(new URL(r.url()).pathname, r.failure()?.errorText),
);
page.on('console', (m) => {
  if (m.type() === 'error') console.log(m.text().slice(0, 195));
});
page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 150)));
page.on('response', (res) => {
  if (res.url().includes('/api/') && res.status() >= 400)
    console.log(res.status(), new URL(res.url()).pathname);
});

const origin = 'http://green-valley-school.localhost:4283';
const dir = resolve('apps/web/dist/web/browser');
const server = createServer((req, res) => {
  const u = new URL(req.url, origin),
    path = resolve(dir, '.' + u.pathname);
  if (
    req.headers.host !== new URL(origin).host ||
    !path.startsWith(dir + sep)
  ) {
    res.writeHead(404);
    return res.end();
  }
  const file = existsSync(path) ? path : dir + '/index.html';
  res.setHeader(
    'Content-Type',
    {
      html: 'text/html',
      js: 'text/javascript',
      css: 'text/css',
      png: 'image/png',
      json: 'application/json',
      svg: 'image/svg+xml',
    }[file.split('.').at(-1)] || 'application/octet-stream',
  );
  createReadStream(file).pipe(res);
});
await new Promise((done) => server.listen(4283, '127.0.0.1', done));
await page.route('**/*', (route) =>
  [origin, 'http://localhost:3000', 'https://tile.openstreetmap.org'].includes(
    new URL(route.request().url()).origin,
  )
    ? route.continue({
        url: route
          .request()
          .url()
          .replace(
            'http://localhost:3000/',
            'http://localhost:' + (process.env.QA_PORT || '3000') + '/',
          ),
      })
    : route.abort(),
);
mkdirSync('docs/fees', { recursive: true });
const shot = async (n) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: 'docs/fees/' + n + '.png' });
  console.log(n);
};
const user = await db.platformUser.create({
  data: {
    email,
    passwordHash: await argon2.hash(password),
    firstName: 'Transport',
    lastName: 'QA',
  },
});
try {
  await db.schoolMembership.create({
    data: {
      schoolId,
      roleId: role.id,
      platformUserId: user.id,
      status: 'ACTIVE',
    },
  });
  await c.portalGuardianAccount.create({
    data: {
      guardianId: id('feeDemoGuardian'),
      platformUserId: user.id,
      linkedBy: createdBy,
    },
  });
  await page.goto(origin + '/login');
  await page.fill('#school-email', email);
  await page.fill('#school-password', password);
  await page.click('button[type=submit]');
  await page.waitForURL('**/school/**');

  const card = page.locator('family-fees');
  await card.locator('details').first().waitFor();
  await card.locator('summary').first().click();
  await card.scrollIntoViewIfNeeded();
  await shot('13-family');
  await page.locator('.child-switcher button').last().click();
  await card.scrollIntoViewIfNeeded();
  await card
    .getByText(/Paid ₹100.00/)
    .first()
    .waitFor();
  assert.match(await card.innerText(), /Due ₹200.00/);
  assert.match(
    await page.locator('.fees-card .card-heading').first().innerText(),
    /9,000/,
  );
  await shot('14-family');
  console.log(await card.innerText().then((x) => x.slice(0, 250)));
} catch (e) {
  console.log(
    'failure',
    page.url(),
    e.stack.slice(0, 480),
    (await page.locator('body').innerText()).slice(-350),
  );
  process.exitCode = 1;
} finally {
  await browser.close();
  server.close();
  await db.platformUser.update({
    where: { id: user.id },
    data: { isActive: false },
  });
  await db.refreshToken.updateMany({
    where: { platformUserId: user.id },
    data: { revokedAt: new Date() },
  });
  await c.portalGuardianAccount.deleteMany({
    where: { platformUserId: user.id, guardianId: id('feeDemoGuardian') },
  });
  await c.$disconnect();
  await db.$disconnect();
}

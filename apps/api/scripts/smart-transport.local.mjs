import { chromium } from 'playwright-core';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@smart-school/database-clients/platform';
import argon2 from 'argon2';
import assert from 'node:assert/strict';
config({ quiet: true });
const url = new URL(process.env.PLATFORM_DATABASE_URL);
assert.equal(url.pathname, '/smart_school_platform');
assert.equal(url.hostname, 'localhost');
assert.equal(url.port, '15432');
const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: url.href }),
});
const schoolId = 'd47ba3ae-ca94-427d-9aa3-87fbc4bbeff2';
const role = await db.schoolRole.findFirstOrThrow({
  where: { schoolId, code: 'SCHOOL_ADMIN' },
});
const password = randomBytes(25).toString('hex') + 'Av!';
const email = 'transport-qa-' + Date.now() + '@demo.invalid';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
page.setDefaultTimeout(30000);
page.on('pageerror', (e) => console.log('pageerror', e.message.slice(0, 150)));
page.on('response', (res) => {
  if (res.url().includes('/api/') && res.status() >= 400)
    console.log(res.status(), new URL(res.url()).pathname);
});
const origin = 'http://green-valley-school.localhost:4300';
await page.route('**/*', (route) =>
  [origin, 'http://localhost:3000', 'https://tile.openstreetmap.org'].includes(
    new URL(route.request().url()).origin,
  )
    ? route.continue()
    : route.abort(),
);
mkdirSync('docs/transport-walkthrough', { recursive: true });
const shot = async (n) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: 'docs/transport-walkthrough/' + n + '.png' });
  console.log(n);
};
const field = (k) =>
  page.locator('app-operations [formcontrolname="' + k + '"]');
const go = async (k) => {
  await page.goto(origin + '/school/transport' + (k ? '/' + k : ''));
  await page
    .locator(
      'app-operations section:not([aria-busy]),app-operations article,[name=routeCode]:visible,[name=allocationStudent]:visible',
    )
    .first()
    .waitFor();
  await page.waitForTimeout(300);
};
const submit = async () => {
  const [res] = await Promise.all([
    page.waitForResponse(
      (x) => x.request().method() === 'POST' && x.url().includes('/transport/'),
    ),
    page.locator('app-operations .primary').click(),
  ]);
  console.log(new URL(res.url()).pathname, res.status());
  assert(res.ok());
  await page.waitForTimeout(500);
};
const user = await db.platformUser.create({
  data: {
    email,
    passwordHash: await argon2.hash(password),
    firstName: 'Transport',
    lastName: 'QA',
  },
});
const temporary = [];
const mobile = 'http://green-valley-school.localhost:8100';
const logs = [];
let updates = 0;
async function account(code) {
  const email = 'transport.' + code.toLowerCase() + '@demo.invalid';
  const u = await db.platformUser.findFirstOrThrow({
    where: {
      email,
      isActive: false,
      memberships: { some: { schoolId, role: { code } } },
    },
  });
  const secret = randomBytes(21).toString('hex') + '!Ag';
  await db.platformUser.update({
    where: { id: u.id, isActive: false },
    data: { isActive: true, passwordHash: await argon2.hash(secret) },
  });
  temporary.push(u.id);
  const p = await browser.newPage({
    viewport: { width: 415, height: 865 },
    permissions: ['geolocation'],
    geolocation: { latitude: 26.85, longitude: 80.95, accuracy: 8 },
  });
  logs.push(p);
  if (code === 'PARENT')
    p.on('websocket', (socket) =>
      socket.on('framereceived', (frame) => {
        if (String(frame.payload).includes('trip.changed')) updates++;
      }),
    );
  p.setDefaultTimeout(20000);
  p.on('pageerror', (e) => console.log(code, e.message.slice(0, 100)));
  p.on('response', (r) => {
    if (r.status() >= 400 && r.url().includes('/api/'))
      console.log(code, new URL(r.url()).pathname, r.status());
  });
  await p.route('**/*', (route) =>
    [
      mobile,
      'http://localhost:3000',
      'https://tile.openstreetmap.org',
    ].includes(new URL(route.request().url()).origin)
      ? route.continue()
      : route.abort(),
  );
  await p.goto(mobile + '/login');
  await p.locator('ion-input[name=email] input').fill(email);
  await p.locator('ion-input[name=password] input').fill(secret);
  await p.locator('ion-button[type=submit]').click();
  await p.waitForTimeout(2500);
  if (
    p.url().endsWith('/login') &&
    (await p.locator('ion-input[name=email] input').inputValue()) === ''
  ) {
    await p.locator('ion-input[name=email] input').fill(email);
    await p.locator('ion-input[name=password] input').fill(secret);
    await p.locator('ion-button[type=submit]').click();
  }
  await p.waitForURL(mobile + (code === 'PARENT' ? '/parent' : '/bus'));
  console.log(code, 'signed in');
  return p;
}
async function capture(p, name) {
  await p.waitForTimeout(600);
  await p.screenshot({ path: 'docs/transport-walkthrough/' + name + '.png' });
  console.log(name);
}
try {
  await db.schoolMembership.create({
    data: {
      schoolId,
      roleId: role.id,
      platformUserId: user.id,
      status: 'ACTIVE',
    },
  });
  await page.goto(origin + '/login');
  await page.fill('#school-email', email);
  await page.fill('#school-password', password);
  await page.click('button[type=submit]');
  await page.waitForURL('**/school/**');
  if (process.argv.includes('--schedule')) {
    await go('trips');
    await field('routeId').selectOption(
      await field('routeId')
        .locator('option')
        .filter({ hasText: 'Gomti Nagar' })
        .first()
        .getAttribute('value'),
    );
    const slot = Number(process.env.DEMO_TRIP_HOUR ?? 10);
    assert(Number.isInteger(slot) && slot >= 0 && slot < 23);
    await field('start').fill(String(slot).padStart(2, '0') + ':00');
    await field('end').fill(String(slot).padStart(2, '0') + ':50');
    await submit();
  }
  const d = await account('DRIVER');
  await d.locator('article').first().waitFor();
  if (
    (await d.getByText('Start trip', { exact: true }).count()) ||
    process.argv.includes('--schedule')
  )
    await d.getByText('Start trip', { exact: true }).click();
  else await d.getByText('Resume GPS', { exact: true }).click();
  await d.getByText('Sharing trip location', { exact: true }).waitFor();
  await capture(d, '21-driver');
  const parent = await account('PARENT');
  await parent
    .locator('school-bus-map')
    .getByText(/DEMO-BUS-1/)
    .first()
    .waitFor();
  await go('tracking');
  await page
    .locator('school-bus-map')
    .getByText(/DEMO-BUS-1/)
    .first()
    .waitFor();
  await d.waitForTimeout(5000);
  const pos = d.waitForResponse(
    (x) => x.url().endsWith('/location') && x.request().method() === 'POST',
  );
  await d
    .context()
    .setGeolocation({ latitude: 26.85025, longitude: 80.95, accuracy: 8 });
  assert.equal((await pos).status(), 201);
  await parent.locator('school-bus-map').getByText(/km\/h/).first().waitFor();
  await parent.waitForTimeout(1200);
  console.log(
    'loaded tiles',
    await parent.locator('.leaflet-tile-loaded').count(),
  );
  await capture(parent, '22-parent');
  await shot('23-fleet');
  const h = await account('HELPER');
  await h
    .locator('article')
    .filter({ hasText: 'STARTED' })
    .getByText('Passengers', { exact: true })
    .first()
    .click();
  const child = h
    .locator('article div')
    .filter({ hasText: /Demo 0 ·/ })
    .first();
  await child.waitFor();
  await child.locator('xpath=following-sibling::button[1]').click();
  await h.getByText(/Demo 0 · BOARDED/).waitFor();
  await capture(h, '24-helper');
  await parent
    .locator('school-bus-map')
    .getByText(/BOARDED/)
    .waitFor();
  await capture(parent, '25-boarded');
  await child.locator('xpath=following-sibling::button[1]').click();
  await h.getByText(/Demo 0 · DROPPED/).waitFor();
  const absent = h.getByText('ABSENT', { exact: true });
  while (await absent.count()) {
    const n = await absent.count();
    await absent.first().click();
    await h.waitForFunction(
      (n) =>
        [...document.querySelectorAll('button')].filter(
          (x) => x.textContent.trim() === 'ABSENT',
        ).length < n,
      n,
    );
  }
  await d.getByText('Complete trip', { exact: true }).first().click();
  await d
    .getByText('Complete trip', { exact: true })
    .first()
    .waitFor({ state: 'hidden' });
  await capture(d, '26-finished');
  await parent.locator('school-bus-map button').first().click();
  await parent.locator('school-bus-map').getByText('No active trips').waitFor();
  await parent
    .locator('details summary')
    .filter({ hasText: 'Ride history' })
    .first()
    .click();
  await parent
    .locator('details textarea')
    .first()
    .fill('Demo pickup change requested');
  await parent.getByText('Send request', { exact: true }).first().click();
  await parent
    .locator('details p')
    .filter({ hasText: 'Demo pickup change requested' })
    .first()
    .waitFor();
  await capture(parent, '29-request');
  await go('requests');
  const request = page
    .locator('.rowline')
    .filter({ hasText: 'Demo pickup change requested' })
    .first();
  await request.locator('button').nth(1).click();
  await request.locator('span').filter({ hasText: 'Approved' }).waitFor();
  await shot('30-review');
  console.log('Parent socket events', updates);
  assert(updates > 0);
} catch (e) {
  console.log(e.message.slice(0, 275));
  for (const p of [page, ...logs])
    console.log(p.url(), (await p.locator('body').innerText()).slice(-240));
  process.exitCode = 1;
} finally {
  await db.platformUser.updateMany({
    where: { id: { in: [user.id, ...temporary] } },
    data: { isActive: false },
  });
  await db.refreshToken.updateMany({
    where: { platformUserId: { in: [user.id, ...temporary] } },
    data: { revokedAt: new Date() },
  });
  await browser.close();
  await db.$disconnect();
}

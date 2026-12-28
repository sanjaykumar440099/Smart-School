import { chromium } from 'playwright-core';
import { randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { config } from 'dotenv';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@smart-school/database-clients/platform';
import argon2 from 'argon2';
import assert from 'node:assert/strict';
assert(
  process.argv.includes('--local-test'),
  'Pass --local-test to create local demo records',
);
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
page.setDefaultTimeout(9000);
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
mkdirSync('docs/transport-map', { recursive: true });
const shot = async (n) => {
  await page.waitForTimeout(1000);
  await page.screenshot({ path: 'docs/transport-map/' + n + '.png' });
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
  await page.context().grantPermissions(['geolocation'], { origin });
  await page
    .context()
    .setGeolocation({ latitude: 26.866, longitude: 80.922, accuracy: 12 });
  await page.goto(origin + '/login');
  await page.fill('#school-email', email);
  await page.fill('#school-password', password);
  await page.click('button[type=submit]');
  await page.waitForURL('**/school/**');
  const root = page.locator('app-school-transport-page'),
    btn = (n) => root.getByRole('button', { name: n, exact: true }),
    go = async (tool) => {
      console.log('Go', tool);
      const link = page.locator('aside a[href$="transport/' + tool + '"]');
      if (await link.isVisible()) {
        await link.click();
        await page.waitForURL('**/transport/' + tool);
      } else await page.goto(origin + '/school/transport/' + tool);
      await root.locator('h1').waitFor();
      await page.waitForTimeout(500);
    },
    field = (name) => root.locator('[name="' + name + '"]'),
    save = async (label = 'Save') => {
      await btn(label).click();
      await root.locator('[role=status],[role=alert]').first().waitFor();
      if (await root.locator('[role=alert]').count())
        throw Error(await root.locator('[role=alert]').first().innerText());
      await root.locator('h1').waitFor();
    };

  const bus = 'MAP-QA-28',
    driver = 'Map QA Demo',
    route = 'Map QA Loop 28';
  const row = (text) =>
    root.locator('tbody tr').filter({ hasText: text }).first();
  const choose = async (selector, text) => {
    const option = selector.locator('option').filter({ hasText: text }).first();
    await selector.selectOption({ label: await option.innerText() });
  };
  await go('vehicles');
  if (!(await row(bus).count())) {
    await btn('Add bus')
      .or(root.locator('.stats-row .primary'))
      .first()
      .click();
    await field('number').fill(bus);
    await field('reg').fill('UP32QA2828');
    await field('capacity').fill('40');
    await save();
  }
  await row(bus).waitFor();

  await go('drivers');
  if (!(await row(driver).count())) {
    await root.locator('.stats-row .primary').click();
    await field('name').fill(driver);
    await field('phone').fill('7000112828');
    await field('licence').fill('MAP-QA-LICENCE-28');
    await field('expiry').fill('2031-04-15');
    await choose(field('bus'), bus);
    await save();
  }
  await row(driver).waitFor();
  assert((await row(driver).innerText()).includes(bus));

  await go('routes');
  if (!(await row(route).count())) {
    await root.locator('.stats-row .primary').click();
    await root.locator('.current-pin').first().waitFor({ state: 'attached' });
    await shot('01-location');
    console.log('location marker', await root.locator('.current-pin').count());
    await page.locator('route-designer input[type=search]').fill('Gomti');
    await page.waitForTimeout(700);
    console.log('matches', await root.locator('.suggest').count());
    await shot('02-local-search');
    await root.locator('.suggest').first().click();
    await field('stopName').fill('QA North Gate');
    await field('pickup').fill('07:15');
    await field('drop').fill('15:30');
    await field('stopFee').fill('500');
    await field('address').fill('Demo north entrance');
    await shot('03-pickup');
    await root.locator('.pin-editor .primary').click();
    await page.waitForTimeout(400);
    const canvas = root.locator('.canvas');
    const rect = await canvas.boundingBox();
    await canvas.click({
      position: { x: rect.width * 0.34, y: rect.height * 0.57 },
    });
    await field('stopName').fill('QA Village');
    await field('stopFee').fill('300');
    await root.locator('.pin-editor .primary').click();
    await page.waitForTimeout(500);
    const pin = root.locator('.pickup-pin').last();
    const box = await pin.boundingBox();
    await page.mouse.move(box.x + 14, box.y + 14);
    await page.mouse.down();
    await page.mouse.move(box.x + 52, box.y + 32, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(450);
    const stops = root.locator('.stop');
    await stops.first().dragTo(stops.last());
    assert.equal(
      await stops.first().locator('input').first().inputValue(),
      'QA Village',
    );
    await field('routeName').fill(route);
    await choose(field('bus'), bus);
    await shot('04-markers');
    await save('Save route');
  }
  await row(route).waitFor();
  await page.reload();
  await row(route).waitFor();
  await shot('05-saved');
  await row(route).getByRole('button', { name: 'Edit' }).click();
  await root.locator('.pickup-pin').first().waitFor();
  assert.equal(await root.locator('.pickup-pin').count(), 2);
  await root.locator('.stop summary').last().click();
  assert.equal(
    await root.locator('.stop input[type=time]').nth(2).inputValue(),
    '07:15',
  );
  assert.equal(
    await root.locator('.stop input[type=number]').last().inputValue(),
    '500',
  );
  await shot('06-reopened');
  await page.locator('select.language').selectOption('hi');
  await page.waitForTimeout(500);
  await page.setViewportSize({ width: 390, height: 844 });
  await root.locator('.search').scrollIntoViewIfNeeded();
  await shot('07-mobile-hi');
  const mobileMap = root.locator('.canvas');
  await mobileMap.click({position:{x:105,y:140}});
  await field('stopName').waitFor();
  await shot('07-mobile-pickup');
  await root.locator('.pin-editor header button').click();
  await page.setViewportSize({ width: 1500, height: 950 });
  await page.locator('select.language').selectOption('en');
  await page.locator('erp-theme .theme-trigger').click();
  await page.locator('erp-theme [data-mode="LIGHT"]').click();
  await page.waitForTimeout(500);
  await shot('07-light');
  await page.context().clearPermissions();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Browser.setPermission', {
    permission: { name: 'geolocation' },
    setting: 'denied',
    origin,
    browserContextId: (await cdp.send('Target.getTargetInfo')).targetInfo
      .browserContextId,
  });
  await go('routes');
  await root.locator('.stats-row .primary').click();
  await root.getByText('Location Permission Denied').waitFor();
  await shot('08-denied');
  await root.locator('.canvas').click({position:{x:210,y:210}});
  await field('stopName').fill('Manual pin after denial');
  await root.locator('.pin-editor .primary').click();
  await root.locator('.pickup-pin').first().waitFor();
  await go('students');
  await choose(field('bus'), bus);
  const grid = root.locator('student-allocation');
  const filters = grid.locator('.filters').nth(1);
  await filters.locator('input').fill('TR-MAP-QA-28');
  const student = row('TR-MAP-QA-28');
  await page.waitForTimeout(350);
  if (await student.count()) {
    await student.locator('input[type=checkbox]').check();
    await choose(student.locator('select'), 'QA North Gate');
    await grid.locator('.stop-fare').filter({ hasText: '500' }).waitFor();
    await grid.locator('.fare select').selectOption('DISCOUNT');
    await grid.locator('.fare input[type=number]').fill('50');
    await grid.locator('.stop-fare').filter({ hasText: '450' }).waitFor();
    await shot('09-allocation');
    await save('Save allocation');
    console.log('Allocation saved');
  }
} catch (e) {
  console.log(e.message.slice(0, 400), 'local route check failed');
  process.exitCode = 1;
} finally {
  await browser.close();
  await db.platformUser.update({
    where: { id: user.id },
    data: { isActive: false },
  });
  await db.refreshToken.updateMany({
    where: { platformUserId: user.id },
    data: { revokedAt: new Date() },
  });
  await db.$disconnect();
}

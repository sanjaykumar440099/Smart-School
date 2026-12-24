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
assert.equal(process.env.NODE_ENV, 'development');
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
const email = 'fees-qa-' + Date.now() + '@demo.invalid';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1500, height: 950 } });
page.setDefaultTimeout(55000);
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
  const row = (text) =>
    root.locator('tbody tr').filter({ hasText: text }).first();
  const choose = async (selector, text) => {
    const option = selector.locator('option').filter({ hasText: text }).first();
    await selector.selectOption({ label: await option.innerText() });
  };
  const ui = page.locator('fee-shell'),
    open = async (k) => {
      console.log('open', k);
      await page.goto(origin + '/school/fees/' + k);
      await ui.locator('.ledger-filters,[role=alert]').first().waitFor();
    },
    f = (k) => ui.locator('[name="' + k + '"]'),
    click = async (name) => {
      await ui.getByRole('button', { name, exact: true }).click();
      await page.waitForTimeout(250);
      await ui.locator('progress').waitFor({ state: 'hidden', timeout: 95000 });
      if (await ui.locator('[role=alert]').count())
        throw Error(await ui.locator('[role=alert]').innerText());
    };
  await open('setup');
  await page.waitForTimeout(1600);
  await shot('00-load');
  console.log(
    await page.evaluate(() =>
      document.elementFromPoint(150, 30).outerHTML.slice(0, 120),
    ),
  );
  if (await page.getByRole('button', { name: 'Expand sidebar' }).count())
    await page.getByRole('button', { name: 'Expand sidebar' }).press('Enter');
  await page.waitForTimeout(500);
  console.log(
    'menus',
    await page.locator('aside a[href*="fees/"]:visible').allInnerTexts(),
  );
  await shot('01-menu');
  if (process.argv.includes('--setup')) {
    await f('class').selectOption({ label: '1' });
    await f('section').selectOption({ label: 'A' });
    for (const [i, n] of [
      'Tuition Fee',
      'Computer Fee',
      'Library Fee',
    ].entries()) {
      if (i) await ui.locator('footer button').first().click();
      await f('head').nth(i).fill(n);
      await f('amount').nth(i).fill(['350', '100', '50'][i]);
    }
    await click('Preview fee breakup');
    await shot('02-setup');
    await click('Save and allocate');
  }
  if (process.argv.includes('--rides')) {
    for (const [bus, route, fare, ids] of [
      ['BUS-01', 'Gomti Nagar Loop', '300', ['GVS102', 'GVS104', 'GVS110']],
      ['BUS-02', 'River Loop', '400', ['GVS103']],
    ]) {
      page.on('response', async (r) => {
        if (r.url().includes('/transport/') && r.status() >= 400)
          console.log((await r.text()).slice(0, 240));
      });
      await go('routes');
      if (!(await row(route).count())) {
        await root.locator('.stats-row .primary').click();
        await field('routeName').fill(route);
        await choose(field('bus'), bus);
        await field('fare').fill(fare);
        await field('effective').fill('2026-04');
        const map = root.locator('.leaflet-container');
        await map.waitFor();
        await page.waitForTimeout(600);
        await map.click({ position: { x: 275, y: 220 } });
        await root
          .locator('.stop input')
          .first()
          .fill(fare === '300' ? 'Indira Nagar' : 'River Park');
        await shot('03-' + bus);
        await save('Save route');
      }
      await go('students');
      await choose(field('bus'), bus);
      const grid = root.locator('student-allocation');
      await field('startFee').fill('2026-04');
      await grid.locator('.filters').nth(1).locator('input').fill('GVS');
      for (const id of ids)
        if (await row(id).count()) {
          await row(id).locator('input').check();
          await row(id).locator('select').selectOption({ index: 1 });
        }
      if (await grid.locator('tbody input:checked').count()) {
        await shot('04-' + bus);
        await save('Save allocation');
      }
    }
  }
  const pick = async (id) => {
    await f('search').fill('GVS' + id);
    await f('student').selectOption({ index: 1 });
    await ui.locator('.person').waitFor();
  };
  if (process.argv.includes('--discounts')) {
    await open('discount');
    for (const [id, amount] of [
      [103, 100],
      [104, 200],
      [105, 100],
      [110, 100],
    ]) {
      await pick(id);
      if ((await ui.innerText()).includes('Demo concession')) continue;
      await f('discount').fill(String(amount));
      await f('reason').fill('Demo concession');
      for (const box of await ui
        .locator('fee-discount section')
        .first()
        .locator('.flex')
        .last()
        .locator('input[type=checkbox]')
        .all())
        await box.check();
      await click('Preview');
      await shot('05-discount');
      await click('Save discount');
    }
  }
  if (process.argv.includes('--receipts')) {
    await open('collection');
    await pick(102);
    await ui.locator('fee-collection input[type=checkbox]').nth(1).check();
    await f('amount').fill('600');
    await click('Preview allocation');
    await ui.locator('fee-collection section').nth(1).scrollIntoViewIfNeeded();
    await shot('15-preview');
    await page.locator('header select.language').first().selectOption('hi');
    await page.waitForTimeout(800);
    const dl = page.waitForEvent('download', { timeout: 60000 });
    await ui.getByRole('button', { name: 'PDF', exact: true }).first().click();
    await (await dl).saveAs('docs/fees/receipt-hi.pdf');
    await page.locator('header select.language').first().selectOption('en');
  }
  if (process.argv.includes('--collect')) {
    await open('collection');
    for (const [id, n] of [
      [102, 600],
      [101, 500],
      [106, 400],
      [107, 600],
      [108, 1300],
      [109, 1500],
      [110, 450],
      [110, 550],
    ]) {
      await pick(id);
      console.log(
        'student',
        id,
        await ui.locator('.cards strong').allInnerTexts(),
      );
      const count = await ui.locator('fee-collection .head button').count();
      if (count >= (id === 110 && n === 550 ? 4 : 2)) continue;
      if (id === 102) await shot('06-collection');
      await f('amount').fill(String(n));
      await click('Preview allocation');
      console.log(
        (await ui.locator('fee-collection section').nth(1).innerText()).slice(
          0,
          320,
        ),
      );
      await shot('07-split-' + id);
      await click('Save payment');
    }
    for (const id of [101, 102]) {
      await pick(id);
      const dl = page.waitForEvent('download', { timeout: 30000 });
      await ui
        .getByRole('button', { name: 'PDF', exact: true })
        .first()
        .click();
      await (await dl).saveAs('docs/fees/receipt-' + id + '.pdf');
    }
    await page.locator('header select.language').first().selectOption('hi');
    await shot('08-hi');
    const dl = page.waitForEvent('download', { timeout: 30000 });
    await ui.getByRole('button', { name: 'PDF', exact: true }).first().click();
    await (await dl).saveAs('docs/fees/receipt-hi.pdf');
    await page.locator('header select.language').first().selectOption('en');
  }
  if (process.argv.includes('--records')) {
    await open('records');
    await f('search').fill('GVS10');
    await ui
      .locator('tbody tr')
      .filter({ hasText: 'GVS102' })
      .locator('input')
      .check();
    await shot('09-register');
    await ui.locator('fee-records .flex button').first().click();
    await ui.locator('[role=status]').waitFor();
    console.log(await ui.locator('[role=status]').innerText());
    await open('reports');
    await f('search').fill('GVS');
    await shot('10-report');
    await page.getByRole('button', { name: 'Appearance' }).first().click();
    await page.getByText('Light Mode', { exact: true }).last().click();
    await shot('11-light');
  }

  if (process.argv.includes('--stop')) {
    await go('students');
    await choose(field('bus'), 'BUS-01');
    await btn('Assigned students').click();
    const pupil = row('GVS110');
    await pupil.waitFor();
    await field('startFee').fill('2027-02');
    await pupil.locator('button').last().click();
    await pupil.locator('button.warn').click();
    await root.locator('[role=status]').first().waitFor();
    await shot('12-stop');
  }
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

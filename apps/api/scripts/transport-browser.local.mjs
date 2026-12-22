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
  if(process.argv.includes('--timings')){
    const url='http://localhost:3000/api/v1/school/transport/live'
    const response=page.waitForResponse(r=>r.url()===url&&r.request().method()==='GET')
    await go('tracking')
    const original=await response
    assert.equal(original.status(),200)
    const auth=await original.request().headerValue('authorization')
    assert(auth)
    const times=[]
    for(let round=0;round<5;round++){
      await Promise.all(Array.from({length:4},async()=>{
        const start=performance.now()
        const r=await page.request.get(url,{headers:{Authorization:auth,'X-Tenant-Host':new URL(origin).hostname},maxRedirects:0})
        assert.equal(r.status(),200)
        assert(Array.isArray(await r.json()))
        times.push(Math.round(performance.now()-start))
      }))
    }
    times.sort((a,b)=>a-b)
    console.log('Read latency ms',times.length,times[9],times[18],times[19])
  } else if (process.argv.includes('--map')) {
    await go('routes');
    const builder = page.locator('route-designer');
    await builder.locator('button').first().click();
    const map = builder.locator('.leaflet-container');
    await map.waitFor();
    for (const [x, y] of [
      [60, 200],
      [150, 130],
      [240, 80],
    ])
      await map.click({ position: { x, y } });
    await builder.locator('.point').first().locator('button').nth(1).click();
    await page.waitForTimeout(400);
    console.log(await builder.locator('.point input').first().inputValue());
    await builder.screenshot({
      path: 'docs/transport-walkthrough/27-draft.png',
    });
    assert.equal(
      await builder.locator('.point input').first().inputValue(),
      'Stop 2',
    );
    await shot('27-builder');
    await go('tracking');
    await page.locator('school-bus-map').waitFor();
    await shot('28-idle');
    await page.locator('.rowline').filter({hasText:'Gomti Nagar'}).first().locator('button').first().click()
    await page.getByRole('button',{name:'Trip history',exact:true}).click()
    await page.locator('app-operations input[type=range]').press('End')
    await shot('31-history')
  } else if (process.argv.includes('--route')) {
    const option = async (loc, part) => {
      const v = await loc
        .locator('option')
        .filter({ hasText: part })
        .first()
        .getAttribute('value');
      assert(v);
      await loc.selectOption(v);
    };
    const n = (k) => page.locator('[name=' + k + ']');
    const send = async (name, status) => {
      const [res] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.request().method() === 'POST' &&
            r.url().includes('/transport/admin'),
        ),
        page
          .locator('form:has([name=' + name + ']) button[type=submit]')
          .click(),
      ]);
      console.log(name, res.status());
      if (res.status() !== status)
        console.log((await res.text()).slice(0, 130));
      assert.equal(res.status(), status);
      await page.waitForTimeout(900);
    };
    const from = process.argv.at(-1);
    if (from === '--route') {
      await go('drivers');
      await option(field('staffId'), 'Support Demo 38');
      await field('licenseNumber').fill('QA-LICENSE-38');
      await field('expiry').fill('2028-10-21');
      await submit();
      await shot('13-driver');
    }
    if (['--route', 'stops'].includes(from)) {
      await go('routes');
      await n('routeCode').fill('QA38');
      await n('routeName').fill('QA Garden Express');
      await option(n('routeVehicle'), 'QA69393205');
      await option(n('routeDriver'), 'T-DEMO-37');
      await n('routeStops').fill(
        ['Rose', 'Lotus', 'Lily', 'Iris', 'Campus']
          .map((s, i) => s + ' | 07:' + String(10 * i).padStart(2, '0'))
          .join('\n'),
      );
      await send('routeCode', 201);
      await shot('14-route');
    }
    if (!['allocate', 'maintenance'].includes(from)) {
      await go('conductors');
      await option(field('routeId'), 'QA38');
      await option(field('staffId'), 'Conductor Demo 22');
      await submit();
      await go('fares');
      await option(field('routeId'), 'QA38');
      await field('distance').fill('10');
      await field('fee').fill('1400');
      await submit();
      await shot('15-fare');
      await go('stops');
      await option(field('routeId'), 'QA38');
      await option(field('stopId'), 'Rose');
      await field('end').fill('16:15');
      await field('fee').fill('1400');
      await submit();
      await shot('16-stop');
    }
    if (from !== 'maintenance') {
      await go('students');
      await option(n('allocationStudent'), 'TR-QA-PUPIL');
      await option(n('allocationRoute'), 'Gomti Nagar');
      await send('allocationStudent', 409);
      await option(n('allocationRoute'), 'QA38');
      await send('allocationStudent', 201);
      await shot('17-allocation');
      await option(n('allocationStudent'), 'TR-QA-PUPIL');
      await send('allocationStudent', 409);
      await go('collection');
      await page.getByText(/TR-/).first().waitFor();
      await shot('18-invoice');
    }
    await go('maintenance');
    await option(field('vehicleId'), 'QA69393205');
    await field('label').fill('Demo tyre replacement');
    await field('amount').fill('4000');
    await submit();
    await shot('19-maintenance');
    await go('trips');
    await option(field('routeId'), 'QA38');
    const [bad] = await Promise.all([
      page.waitForResponse((x) => x.url().endsWith('/transport/trips')),
      page.locator('app-operations .primary').click(),
    ]);
    assert.equal(bad.status(), 409);
    await shot('20-restricted');
  } else if (process.argv.includes('--finish')) {
    await go('trips');
    const target = page
      .locator('.rowline')
      .filter({ hasText: 'Alambagh' })
      .filter({ hasText: 'Started' })
      .first();
    await target.locator('button').first().click();
    const absent = page.getByRole('button', { name: 'Absent', exact: true });
    await absent.first().waitFor();
    while (await absent.count()) {
      const n = await absent.count();
      const [res] = await Promise.all([
        page.waitForResponse((r) => r.url().includes('/transport/attendance/')),
        absent.first().click(),
      ]);
      assert(res.ok());
      await page.waitForFunction(
        (n) =>
          [...document.querySelectorAll('button')].filter(
            (b) => b.textContent.trim() === 'Absent',
          ).length < n,
        n,
      );
      await page.waitForTimeout(200);
    }
    await page.waitForTimeout(600);
    await target
      .getByRole('button', { name: 'Completed', exact: true })
      .click();
    await page
      .locator('app-operations h2')
      .filter({ hasText: 'Completed' })
      .waitFor();
    await shot('11-complete');
  } else if (!process.argv.includes('--reports')) {
    await go('');
    await shot('01-dashboard');
    await go('vehicles');
    await shot('02-vehicles');
    const tag = 'QA' + Date.now().toString().slice(-8);
    const send = async (selector) => {
      const [res] = await Promise.all([
        page.waitForResponse(
          (r) =>
            r.request().method() === 'POST' &&
            r.url().includes('/transport/admin'),
        ),
        page.locator(selector).locator('button[type=submit]').click(),
      ]);
      console.log('admin operation', res.status());
      await page.waitForTimeout(1000);
      return res.status();
    };
    await page.fill('[name=registration]', tag);
    assert.equal(await send('form:has([name=registration])'), 201);
    await page.fill('[name=registration]', tag);
    assert.equal(await send('form:has([name=registration])'), 409);
    await go('documents');
    await field('vehicleId').selectOption({ index: 1 });
    await field('label').fill('Insurance ' + tag);
    await field('expiry').fill('2027-12-01');
    await submit();
    const row = page.locator('.rowline').filter({ hasText: tag });
    await row
      .locator('input[type=file]')
      .setInputFiles({
        name: 'demo.png',
        mimeType: 'image/png',
        buffer: await page.screenshot(),
      });
    await row.locator('button').waitFor();
    await shot('03-documents');
    await go('fuel');
    await field('vehicleId').selectOption({ index: 1 });
    await field('quantity').fill('35');
    await field('amount').fill('3200');
    await field('odometer').fill('5000');
    await field('label').fill('Diesel ' + tag);
    await submit();
    await shot('04-fuel');
    await go('trips');
    await field('routeId').selectOption({ index: 1 });
    await submit();
    await shot('05-trips');
    const trip = page
      .locator('.rowline')
      .filter({ hasText: 'Scheduled' })
      .first();
    await trip.getByRole('button', { name: 'Started', exact: true }).click();
    await page.waitForTimeout(800);
    await page
      .locator('.rowline')
      .filter({ hasText: 'Started' })
      .first()
      .locator('button')
      .first()
      .click();
    await page
      .getByRole('button', { name: 'Boarded', exact: true })
      .first()
      .click();
    await page
      .getByRole('button', { name: 'Dropped', exact: true })
      .first()
      .click();
    await page.waitForTimeout(500);
    await shot('06-manifest');
    await go('tracking');
    await page
      .locator('.rowline')
      .filter({ hasText: 'Started' })
      .first()
      .locator('button')
      .first()
      .click();
    await page.getByRole('button', { name: 'Simulate a GPS reading' }).click();
    await page.getByText(/22 km/).first().waitFor();
    await shot('07-simulated');
  }
  if (!process.argv.includes('--timings') && !process.argv.includes('--route') && !process.argv.includes('--map')) {
    await go('reports');
    const [xlsx] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Excel', exact: true }).click(),
    ]);
    await xlsx.saveAs('deployment/temporary/capacity.xlsx');
    await page.pdf({
      path: 'deployment/temporary/transport.pdf',
      format: 'A4',
    });
    const [csv] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'CSV', exact: true }).click(),
    ]);
    await csv.saveAs('deployment/temporary/capacity.csv');
    await shot('08-reports');
    await page.locator('erp-theme .theme-trigger').first().click();
    await page.locator('[data-mode=DARK]').click();
    await shot('12-dark');
    await page.locator('select.language').selectOption('hi');
    await page.waitForTimeout(700);
    await shot('09-hindi');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.locator('app-operations article').first().waitFor();
    await shot('10-mobile');
  }
  //MORE
} catch (e) {
  console.log(
    'failure',
    page.url(),
    e.message.split('\n')[0],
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

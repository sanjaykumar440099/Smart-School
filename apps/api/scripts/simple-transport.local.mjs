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
page.setDefaultTimeout(40000);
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
mkdirSync('docs/transport-simple', { recursive: true });
const shot = async (n) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: 'docs/transport-simple/' + n + '.png' });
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
const root=page.locator('app-school-transport-page'),btn=n=>root.getByRole('button',{name:n,exact:true}),go=async tool=>{
console.log('Go',tool);const link=page.locator('aside a[href$="transport/'+tool+'"]'); if(await link.isVisible()){await link.click();await page.waitForURL('**/transport/'+tool)}else await page.goto(origin+'/school/transport/'+tool)
await root.locator('h1').waitFor();await page.waitForTimeout(500)
}, field=name=>root.locator('[name="'+name+'"]'), save=async(label='Save')=>{
await btn(label).click()
await root.locator('[role=status],[role=alert]').first().waitFor()
if(await root.locator('[role=alert]').count())throw Error(await root.locator('[role=alert]').first().innerText())
await root.locator('h1').waitFor()
}
const bus='GV-40',driver='Kiran Demo',route='Gomti Park Loop'
const row=text=>root.locator('tbody tr').filter({hasText:text}).first()
const choose=async(selector,text)=>{
const option=selector.locator('option').filter({hasText:text}).first()
await selector.selectOption({label:await option.innerText()})
}
await go('vehicles')
if(await page.getByRole('button',{name:'Expand sidebar'}).count())await page.getByRole('button',{name:'Expand sidebar'}).click()
await page.waitForTimeout(500)
if(!await page.locator('aside a[href$="transport/drivers"]').isVisible())await page.getByRole('button',{name:'Transport Management'}).click()
await page.waitForTimeout(450)
console.log('sidebar',await page.locator('aside a[href*="transport"]:visible').allInnerTexts())
assert.equal(await page.locator('aside a[href*="transport"]:visible').count(),4);await shot('01-sidebar')
if(!await row(bus).count()){
 await btn('Add bus').or(root.locator('.stats-row .primary')).first().click()
 await field('number').fill(bus)
 await field('reg').fill('UP32GV4040')
 await field('capacity').fill('40')
 await save()
}
await row(bus).waitFor()
await shot('02-buses')
await go('drivers')
if(!await row(driver).count()){
 await root.locator('.stats-row .primary').click()
 await field('name').fill(driver)
 await field('phone').fill('7000112040')
 await field('licence').fill('DEMO-LICENCE-4040')
 await field('expiry').fill('2031-04-15')
 await choose(field('bus'),bus)
 await save()
}
await row(driver).waitFor()
assert((await row(driver).innerText()).includes(bus))
await shot('03-drivers')
await go('routes')
if(!await row(route).count()){
 await root.locator('.stats-row .primary').click()
 await field('routeName').fill(route)
 await choose(field('bus'),bus)
 const map=root.locator('.leaflet-container')
 await map.waitFor()
 if(await root.locator('.setup').count()){
 await map.click({position:{x:285,y:230}})
 await btn('Confirm school location').click()
 await root.locator('fieldset b').first().waitFor()
 }
 const search=root.locator('route-designer input[type=search]')
 for(let i=1;i<=5;i++){
 await search.fill('Gomti Nagar '+i)
 await root.locator('.suggest').first().click()
 await root.locator('.pin-editor .primary').click()
 }
 const stops=root.locator('.stop')
 await stops.first().dragTo(stops.nth(2))
 assert.equal(await stops.first().locator('input').first().inputValue(),'Gomti Nagar 2')
 const pin=root.locator('.pickup-pin').first()
 const box=await pin.boundingBox()
 const x=box.x+14,y=box.y+14
 await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+50,y+30,{steps:15});await page.mouse.up()
 await shot('04-map')
 await save('Save route')
}
await row(route).waitFor()
await shot('05-routes')
await row(route).getByRole('button',{name:'Edit'}).click()
await root.locator('.stop-pin').first().waitFor()
assert.equal(await root.locator('.stop').count(),5)
assert.equal(await root.locator('.stop input').first().inputValue(),'Gomti Nagar 2')
await root.locator('.stop summary').first().click()
await root.locator('.stop').first().locator('input[type=time]').nth(0).fill('07:30')
await root.locator('.stop').first().locator('input[type=time]').nth(1).fill('15:45')
await root.locator('.stop summary').first().click()
await shot('04-map')
await save('Save route')
await go('students')
await choose(field('bus'),bus)

const grid=root.locator('student-allocation')
const filters=grid.locator('.filters').nth(1)
await choose(filters.locator('select').first(),'Transport Demo')
await filters.locator('select').nth(1).selectOption({label:'A'})
await filters.locator('input').fill('TR-SIMPLE')
if(await row('TR-SIMPLE-0').count()){
 await grid.locator('thead input').check()
 await grid.locator('label.line select').selectOption({index:1})
 await row('TR-SIMPLE-1').locator('select').selectOption({index:2})
 assert.match(await grid.locator('footer').innerText(),/36/)
 await shot('06-allocation')
 await save('Save allocation')
}
await go('students')
await choose(field('bus'),bus)
assert.equal(await row('TR-SIMPLE-0').count(),0)
await btn('Assigned students').click()
await row('TR-SIMPLE-0').waitFor()
assert.equal(await grid.locator('.cards strong').allInnerTexts().then(x=>x.join(',')),'40,4,36')
await shot('07-assigned')
await row('TR-SIMPLE-0').getByRole('button',{name:'Change bus or pickup'}).click()
await choose(field('bus'),'DEMO-BUS-1 ·')
await row('TR-SIMPLE-0').locator('select').selectOption({index:1})
assert.match(await grid.locator('footer').innerText(),/-1/)
assert(await btn('Save allocation').isDisabled())
await shot('08-capacity')
await btn('Cancel').click()
await choose(field('bus'),bus)
await btn('Assigned students').click()
await page.reload()
await root.locator('h1').waitFor()
await choose(field('bus'),bus)
await btn('Assigned students').click()
await row('TR-SIMPLE-0').waitFor()
const appearance=page.getByRole('button',{name:'Appearance'})
await appearance.click()
await page.getByText('Light Mode',{exact:true}).last().click()
await shot('09-light')
await appearance.click()
await page.getByText('Dark Mode',{exact:true}).last().click()
const lang=page.locator('header select').last()
await lang.selectOption({label:'हिन्दी'})
await root.getByText('विद्यार्थी आवंटन',{exact:true}).first().waitFor()
await shot('10-hindi')
await lang.selectOption({label:'English'})
await page.setViewportSize({width:390,height:844})
await shot('11-mobile')
await page.setViewportSize({width:1500,height:950})
await page.goto(origin+'/school/students')
const finder=page.getByPlaceholder('Search by name or admission no...')
await finder.fill('TR-SIMPLE-0')
await page.locator('tr').filter({hasText:'TR-SIMPLE-0'}).first().click()
const ride=page.getByText(/GV-40/).last()
await ride.scrollIntoViewIfNeeded()
await shot('12-profile')
await page.locator('a[href*="transport/students"]').filter({hasText:'Assign transport'}).click()
await row('TR-SIMPLE-0').waitFor()
console.log('Student preselection verified')
} catch (e) {
  console.log(
    'failure',
    page.url(),
    e.stack.slice(0,480),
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

// Read-only website regression against the local demo database. No publishing or seeding.
import { chromium } from 'playwright';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';

const secrets = JSON.parse(readFileSync(homedir() + '/.smart-school-website-local.json'));
const api = 'http://localhost:3000/api/v1';
const web = 'http://localhost:4200';
const tenant = 'green-valley-school.localhost';
const school = 'http://' + tenant + ':4300';
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
async function page() {
  const p = await browser.newPage({ viewport: { width: 1440, height: 930 } });
  p.setDefaultTimeout(15000);
  p.on('pageerror', e => errors.push(e.message));
  return p;
}
async function login(p, platform) {
  const role = platform ? 'platform' : 'school';
  await p.goto(platform ? web + '/platform/login' : school + '/login');
  await p.fill('#' + role + '-email', platform ? 'website-admin@example.test' : 'website-school@example.test');
  await p.fill('#' + role + '-password', platform ? secrets.admin : secrets.school);
  await p.click('button[type=submit]');
  await p.locator('.desktop-toggle').waitFor();
  console.log(role, 'authenticated');
}
async function logout(p) {
  await p.locator('aside .sign-out').click();
  await p.waitForURL(/\/login/);
}
try {
  const visitor = await page();
  let firstAsset;
  for (const host of [tenant, 'maple-grove-demo.localhost', 'website-riverbank-demo.localhost', 'teacher-lab.localhost', 'sunrise-public-school.localhost']) {
    const headers = { 'X-Tenant-Host': host };
    const result = await fetch(api + '/public/website', { headers });
    assert.equal(result.status, 200, host);
    const data = await result.json();
    assert.deepEqual(Object.keys(data).sort(), ['content', 'publishedAt', 'template']);
    const media = data.content.lists.banners[0].image;
    const url = api + '/public/website/media/';
    assert.equal((await fetch(url + media, { headers })).status, 200);
    if (firstAsset) assert.equal((await fetch(url + firstAsset, { headers })).status, 404);
    firstAsset ??= media;
    await visitor.goto('http://' + host + ':4200/');
    await visitor.locator('school-website .site').waitFor();
    assert.ok((await visitor.locator('body').innerText()).includes(data.content.settings.title));
    console.log(host, 'published and isolated');
  }
  assert.equal((await fetch(api + '/public/website', { headers: { 'X-Tenant-Host': 'unknown.invalid' } })).status, 404);
  await visitor.route('**/public/website', route => route.fulfill({ status: 404, json: {} }));
  for (const port of [4200, 4300]) {
    await visitor.goto('http://' + tenant + ':' + port + '/');
    await visitor.getByText('Website Coming Soon').waitFor();
    assert.equal(await visitor.locator('school-coming-soon strong').innerText(), 'Green Valley School');
    await visitor.locator('school-coming-soon a').click();
    await visitor.waitForURL('**/login');
    console.log(port, 'branded unpublished fallback and login');
  }
  const admin = await page();
  await login(admin, true);
  const info = await (await fetch(api + '/public/tenant-config', { headers: { 'X-Tenant-Host': tenant } })).json();
  await admin.goto(web + '/platform/schools/' + info.tenant.id);
  for (const [tab, heading] of [['Branding', 'School identity'], ['Domains', 'School domains']]) {
    await admin.getByRole('button', { name: tab, exact: true }).click();
    await admin.getByRole('heading', { name: heading, exact: true }).waitFor();
  }
  await admin.getByText(tenant, { exact: true }).first().waitFor();
  assert.equal(await admin.getByText('Website Templates').count(), 0);
  console.log('School workspace, Branding and Domains passed');
  await logout(admin);
  const cms = await page();
  await login(cms, false);
  await cms.goto(school + '/school/website/dashboard');
  await cms.locator('.studio .summary').waitFor();
  await cms.locator('.studio progress').waitFor({ state: 'hidden' });
  await cms.locator('aside button[title="Website Management"]').waitFor();
  console.log('School content workspace passed');
  await logout(cms);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}

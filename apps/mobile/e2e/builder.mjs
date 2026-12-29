import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';
const secrets = JSON.parse(
  readFileSync(homedir() + '/.smart-school-builder-local.json'),
);
const port = Number(process.env.BUILDER_WEB_PORT || 4200);
const api = 'http://localhost:3000/api/v1',
  web = 'http://localhost:' + port,
  school = 'http://greenvalley.localhost:4300';
const dir = new URL('../../../docs/website-builder/', import.meta.url);
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
const errors = [];
async function page() {
  const p = await browser.newPage({ viewport: { width: 1600, height: 960 } });
  p.setDefaultTimeout(15000);
  p.on('request', (r) => {
    if (r.url().startsWith(api) && r.headers()['authorization'])
      p.token = r.headers()['authorization'];
  });
  p.on('pageerror', (e) => {
    console.log(e.message.slice(0, 140));
    errors.push(e.message);
  });
  p.on('dialog', (d) => d.accept());
  p.on('response', (r) => {
    if (r.status() >= 400)
      errors.push(r.status() + ' ' + r.url().slice(0, 110));
  });
  return p;
}
async function shot(p, name) {
  await p.waitForTimeout(600);
  await p.screenshot({
    path: decodeURIComponent(new URL(name + '.png', dir).pathname).replace(
      /^\/(\w:)/,
      '$1',
    ),
  });
}
async function login(p, admin) {
  const role = admin ? 'platform' : 'school';
  await p.goto(admin ? web + '/platform/login' : school + '/login');
  await p.fill(
    '#' + role + '-email',
    admin ? 'builder-admin@example.test' : 'greenvalley-admin@example.test',
  );
  await p.fill(
    '#' + role + '-password',
    admin ? secrets.admin : secrets.school,
  );
  await p.click('button[type=submit]');
  await p.locator('.desktop-toggle').waitFor();
}
const button = (p, name) =>
  p.getByRole('button', { name, exact: true }).first();
const visitor = await page(),
  admin = await page(),
  cms = await page();
try {
  for (const slug of [
    'greenvalley',
    'sunrise',
    'littlestars',
    'delhismart',
    'greenearth',
  ]) {
    await visitor.goto('http://' + slug + '.localhost:' + port + '/');
    await visitor.locator('layout-tree header').waitFor();
    await visitor.locator('layout-tree footer').waitFor();
    await visitor
      .locator('.visual img')
      .first()
      .evaluate((img) => img.decode());
    await shot(visitor, slug);
    console.log(
      slug,
      await visitor.locator('.node').count(),
      await visitor.locator('h1').first().innerText(),
    );
    await visitor.setViewportSize({ width: 390, height: 844 });
    await visitor.waitForTimeout(200);
    const overflow = await visitor.evaluate(
      () => document.documentElement.scrollWidth - innerWidth,
    );
    assert.equal(overflow, 0);
    await visitor.setViewportSize({ width: 1600, height: 960 });
  }
  await login(admin, true);
  await login(cms, false);
  const host = 'greenvalley.localhost';
  const call = async (p, path, method = 'GET', data, status = 200) => {
    const headers = { Authorization: p.token, 'X-Tenant-Host': host };
    const response = await p.request.fetch(api + '/' + path, {
      method,
      headers,
      data,
    });
    assert.ok(
      response.status() === status ||
        (status === 200 && response.status() === 201),
      path +
        ' ' +
        response.status() +
        ' ' +
        (response.ok() ? '' : (await response.text()).slice(0, 150)),
    );
    return response.json();
  };
  const before = await call(cms, 'school/website');
  assert.equal(before.pending, false, 'Refusing to overwrite an unpublished school draft');
  assert.equal(before.draft.lists.pages.length, 10);
  assert.equal(before.draft.lists.banners.length, 5);
  const initialVersion = before.versions[0].id;

  await admin.getByRole('link', { name: 'Website Builder' }).click();
  await admin.locator('.mini').first().waitFor();
  await shot(admin, 'dashboard');
  await admin
    .locator('select[aria-label="School"]')
    .selectOption({ label: 'Green Valley School · greenvalley' });
  await admin.locator('.studio progress').waitFor({ state: 'hidden' });
  await button(admin, 'Create Layout').click();
  const drag = async (key, zone = '.sheet layout-tree > .zone') => {
    await admin
      .locator('[data-key="' + key + '"]')
      .dragTo(admin.locator(zone).last());
    await admin
      .locator('.sheet .' + key)
      .first()
      .waitFor({ state: 'attached' });
  };
  await drag('header-01');
  await drag('banner-01');
  await button(admin, '＋ Add row').click();
  await drag('principal-01', '.cell:first-child .zone');
  await drag('notice-01', '.cell:last-child .zone');
  await drag('gallery-01');
  await drag('events-01');
  await drag('footer-01');
  await admin.locator('.props input[type=checkbox]').first().check();
  await admin.locator('[title=Undo]').click();
  await admin.locator('[title=Redo]').click();
  await admin.fill('[aria-label="Layout name"]', 'Browser check ' + Date.now());
  await button(admin, 'Preview').click();
  for (const n of [390, 820, 1440]) await button(admin, n + 'px').click();
  await button(admin, 'Edit').click();
  await admin.locator('.sheet .footer-01').first().click();
  await admin.locator('.desk').evaluate((e) => e.scrollTo(0, 0));
  await shot(admin, 'builder');
  await button(admin, 'Save draft').click();
  await admin.getByText('Layout saved').waitFor();
  await button(admin, 'Assign to school').click();
  await admin.getByText(/Assigned to school draft/).waitFor();
  console.log('Builder passed');
  await cms.goto(school + '/school/website/dashboard');
  await cms.locator('.studio .summary').waitFor();
  await cms.locator('.studio progress').waitFor({ state: 'hidden' });
  await shot(cms, 'cms');
  await cms.goto(school + '/school/website/footer');
  await cms.locator('.studio progress').waitFor({ state: 'hidden' });
  await cms.getByText(/restricted editing/).waitFor();
  console.log('School draft and lock passed');
  const live = async () =>
    await (
      await fetch(api + '/public/website', {
        headers: { 'X-Tenant-Host': host },
      })
    ).json();
  let base = await live();
  const schoolRow = (await call(admin, 'website-builder/schools')).find(
    (x) => x.slug === 'greenvalley',
  );
  const path = 'schools/' + schoolRow.id + '/website-layout';
  const assignment = await call(admin, path);
  const starter = assignment.website.designHistory.find(
    (x) => x.version.layout.name === 'Academic Excellence',
  );
  assert.ok(starter);
  const root = 'school/website';
  let state = await call(cms, root);
  assert.equal(state.draftDesign.pages[0].blocks.at(-1).locked, true);
  const draft = structuredClone(state.draft);
  draft.settings.footerAbout = 'Disallowed';
  await call(
    cms,
    root + '/draft',
    'PUT',
    { revision: state.revision, content: draft },
    403,
  );
  const specs = await call(admin, 'website-builder/components');
  assert.ok(specs.length >= 50);
  const history = await call(admin, 'website-builder/components?versions=all');
  for (const spec of specs)
    assert.equal(spec.version, Math.max(...history.filter((x) => x.key === spec.key).map((x) => x.version)));
  assert.equal((await call(admin, 'website-builder/components/' + specs[0].key)).version, specs[0].version);
  const all = {
    schemaVersion: 1,
    pages: [
      {
        slug: 'home',
        blocks: specs.map((c) => ({
          key: c.key,
          id: crypto.randomUUID(),
          style: {},
          hide: [],
          locked: false,
          editable: c.fields,
          version: c.version,
        })),
      },
    ],
  };
  const bad = structuredClone(all);
  bad.pages[0].blocks[0].version = 999;
  await call(
    admin,
    'website-builder/layouts',
    'POST',
    { name: 'Invalid', design: bad },
    400,
  );
  const library = await call(admin, 'website-builder/layouts', 'POST', {
    name: 'Component test ' + Date.now(),
    design: all,
  });
  const copy = await call(
    admin,
    'website-builder/layouts/' + library.id + '/duplicate',
    'POST',
    {},
  );
  assert.notEqual(copy.id, library.id);
  await admin.reload();
  await button(admin, 'Layout Library').click();
  await admin
    .locator('.cards article')
    .filter({ hasText: copy.name })
    .first()
    .getByText('Edit', { exact: true })
    .click();
  await admin.waitForFunction(
    (count) => document.querySelectorAll('.sheet .node > :not(small):not([role=status])').length === count,
    specs.length,
  );
  console.log(
    'Built-in dynamic component mounts, invalid config and duplication passed',
  );
  for (const l of [copy, library])
    await call(admin, 'website-builder/layouts/' + l.id, 'DELETE');
  await cms.goto(school + '/school/website/banners');
  await cms.locator('.studio .record').first().waitFor();
  await cms.locator('.studio progress').waitFor({ state: 'hidden' });
  await button(cms, '＋ Add new').click();
  const file = decodeURIComponent(
    new URL('greenvalley.png', dir).pathname,
  ).replace(/^\/(\w:)/, '$1');
  await cms.locator('#cms-image').setInputFiles([file, file]);
  await cms.waitForFunction(
    () => document.querySelectorAll('.studio .record').length === 7,
  );
  await cms.locator('.studio progress').waitFor({ state: 'hidden' });
  await button(cms, 'Save draft').click();
  await cms.getByText('Draft saved', { exact: true }).waitFor();
  state = await call(cms, root);
  const content = state.draft;
  assert.equal(content.lists.banners.length, 7);
  const row = (prefix) => ({
    id: crypto.randomUUID(),
    title: prefix,
    titleHi: 'नया कार्य',
    active: '1',
    public: '1',
  });
  const newPage = {
    ...row('Campus journal'),
    description: 'A new school publication.',
    slug: 'campus-journal',
  };
  const menu = { ...row('Journal'), position: 'header', page: newPage.id };
  content.lists.pages.push(newPage);
  content.lists.menus.push(menu, {
    ...row('Latest edition'),
    position: 'header',
    page: newPage.id,
    parent: menu.id,
  });
  content.lists.notices.push(row('Journal released'));
  content.lists.events.push({ ...row('Journal launch'), start: '2027-02-01' });
  content.lists.media.push({
    ...row('Workshop'),
    image: content.lists.banners[0].image,
    album: content.lists.albums[0].id,
  });
  content.lists.principal[0].description = 'Welcome to our new campus journal.';
  state = await call(cms, root + '/draft', 'PUT', {
    revision: state.revision,
    content,
  });
  assert.deepEqual((await live()).design, base.design);
  await call(cms, root + '/publish', 'POST', { revision: state.revision });
  const next = await live();
  assert.deepEqual(next.design, state.draftDesign);
  assert.equal(next.content.lists.pages.length, 11);
  await visitor.goto('http://greenvalley.localhost:' + port + '/p/campus-journal');
  await visitor.getByRole('heading', { name: 'Campus journal' }).waitFor();
  await visitor.goto('http://greenvalley.localhost:' + port + '/');
  await visitor.locator('layout-tree header').waitFor();
  await visitor.locator('header .tools button').first().click();
  await visitor.locator('.site[lang=hi]').waitFor();
  await visitor.locator('header .tools button').first().click();
  await visitor.locator('.controls button').last().click();
  await visitor.locator('.photo').first().click();
  await visitor.locator('.light').click();
  console.log(
    'Draft preservation, publication, pages, language, gallery and slider passed',
  );
  const schoolNow = await call(admin, path);
  await call(admin, path + '/restore', 'POST', {
    versionId: starter.versionId,
    revision: schoolNow.website.revision,
  });
  state = await call(cms, root);
  assert.equal(state.draft.lists.pages.length, 11);
  state = await call(cms, root + '/restore/' + initialVersion, 'POST', {
    revision: state.revision,
  });
  await call(cms, root + '/publish', 'POST', { revision: state.revision });
  assert.equal((await live()).content.lists.pages.length, 10);
  assert.equal((await live()).content.lists.banners.length, 5);
  await visitor.reload();
  await visitor.locator('#enquire form').waitFor();
  const email = 'demo' + Date.now() + '@example.test';
  for (const [k, value] of Object.entries({
    name: 'Visitor Test',
    email,
    phone: '9000000000',
    message: 'Request for the new admissions guide',
  }))
    await visitor.locator('#enquire [formcontrolname="' + k + '"]').fill(value);
  await visitor.locator('#enquire form button').click();
  await visitor.getByText('Thank you. Your enquiry was received.').waitFor();
  assert.ok(
    (await call(cms, root + '/enquiries')).some((x) => x.email === email),
  );
  console.log(
    'Layout restore, content rollback and admission persistence passed',
  );
  assert.deepEqual(errors, []);
} catch (e) {
  for (const p of [admin, cms, visitor])
    console.log(p.url(), (await p.locator('body').innerText()).slice(-220));
  throw e;
} finally {
  await browser.close();
}

import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const keys = readdirSync(homedir()).filter((name) =>
  /^\.smart-school-teacher-demo-[a-f0-9-]+\.json$/.test(name),
);
assert.equal(keys.length, 1, 'Expected one local demo credential file');
const [account] = JSON.parse(readFileSync(join(homedir(), keys[0]), 'utf8'));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const p = await browser.newPage({ viewport: { width: 375, height: 812 } });
const base = 'http://maple-grove-demo.localhost:8100';
const dir = new URL('../../../docs/teacher-screens/', import.meta.url);
mkdirSync(dir, { recursive: true });
p.setDefaultTimeout(12000);
const el = (s) => p.locator(s).first(),
  button = (t) => p.getByRole('button', { name: t, exact: true }).first().click();
const shot = async (name) => {
  await p.waitForTimeout(350);
  await p.screenshot({
    path: join(decodeURIComponent(dir.pathname).replace(/^\/(\w:)/, '$1'), name + '.png'),
  });
};
const nav = async (path) => {
  await el('a[href="/teacher/' + path + '"]').click();
  await p.waitForURL('**/teacher/' + path);
};
const confirm = () => el('ion-alert button:last-child').click();
p.on('pageerror', (e) => console.log('PAGE', e.message.slice(0, 140)));
p.on('response', (r) => {
  if (r.url().includes('/api/v1/') && r.status() >= 400) console.log(r.status(), new URL(r.url()).pathname);
});
try {
  await p.goto(base + '/teacher');
  await p.waitForURL('**/login');
  await el('ion-input input').fill(account.email);
  const login = async (password) => {
    await el('ion-input[type=password] input').fill(password);
    await el('ion-button').click();
  };
  await login('incorrect-demo-value');
  await el('.error-note').waitFor();
  await login(account.password);
  await el('.hero').waitFor();
  await p.reload();
  await el('.hero').waitFor();
  assert.deepEqual(await p.locator('.stats b').allTextContents(), ['4', '4', '4']);
  await shot('dashboard');
  await p.evaluate(() => {
    const key = 'smart-school.auth-session.v1';
    const session = JSON.parse(sessionStorage.getItem(key));
    session.expiresAt = 1;
    sessionStorage.setItem(key, JSON.stringify(session));
  });
  const rotated = p.waitForResponse(
    (r) => r.url().endsWith('/auth/school/refresh') && r.request().method() === 'POST',
  );
  await p.reload();
  assert((await rotated).ok());
  await el('.hero').waitFor();
  await p.context().setOffline(true);
  await el('.warn').waitFor();
  await p.context().setOffline(false);
  await el('.warn').waitFor({ state: 'hidden' });
  console.log('login, guard, reload and counts passed');
  await nav('classes');
  await el('teacher-classes section').waitFor();
  await shot('classes');
  await nav('students');
  await el('details summary').click();
  await shot('students');
  await nav('attendance');
  const register = el('teacher-attendance section select');
  await register.waitFor();
  for (const status of ['ABSENT', 'PRESENT']) {
    await register.selectOption(status);
    await button('Save attendance');
    await confirm();
    await el('ion-toast').waitFor();
    await p.reload();
    await register.waitFor();
    assert.equal(await register.inputValue(), status);
  }
  await shot('attendance');
  console.log('attendance passed');
  await nav('homework');
  await el('teacher-homework section').waitFor();
  await button('＋ Create');
  await el('[formcontrolname=title]').fill('Practice worksheet');
  await el('[formcontrolname=instructions]').fill('Read chapter three.');
  await button('Save draft');
  const draft = p.locator('section.panel').filter({ hasText: 'Practice worksheet' }).first();
  await draft.getByText('Edit draft').click();
  await el('[formcontrolname=title]').fill('Practice worksheet edited');
  await button('Save draft');
  await p.getByText('Practice worksheet edited').first().waitFor();
  await draft.getByText('Delete').click();
  await confirm();
  await p.getByText('Practice worksheet edited').first().waitFor({ state: 'hidden' });
  await shot('homework');
  await button('＋ Create');
  assert(await p.getByText('Save draft').first().isDisabled());
  const title = 'Reading practice ' + Date.now();
  await el('[formcontrolname=title]').fill(title);
  await el('[formcontrolname=instructions]').fill('Summarise one page.');
  await button('Save draft');
  const reading = p.locator('section.panel').filter({ hasText: title }).filter({ hasText: 'Draft' }).first();
  await reading.getByText('Publish', { exact: true }).click();
  await confirm();
  const published = p
    .locator('section.panel')
    .filter({ hasText: title })
    .filter({ hasText: 'Review submissions' })
    .first();
  await published.getByText('Review submissions').click();
  await el('teacher-homework form select').selectOption('SUBMITTED');
  await el('teacher-homework textarea').fill('Excellent effort');
  const reviewed = p.waitForResponse(
    (r) => r.url().endsWith('/submissions') && r.request().method() === 'PUT',
  );
  const [response] = await Promise.all([reviewed, button('Save feedback')]);
  assert(response.ok());
  console.log('draft CRUD passed');
  await nav('settings');
  await nav('examinations');
  await el('button.panel').click();
  const mark = el('teacher-examinations input');
  const target = (await mark.inputValue()) === '39' ? '38' : '39';
  await mark.fill(target);
  await button('Save marks');
  const saved = p.waitForResponse((r) => r.url().endsWith('/marks') && r.request().method() === 'POST');
  await confirm();
  assert((await saved).ok());
  await p.reload();
  await el('button.panel').click();
  await mark.waitFor();
  assert.equal(await mark.inputValue(), target);
  await shot('marks');
  console.log('marks passed');
  await nav('notifications');
  await el('article').waitFor();
  await shot('updates');
  for (const t of ['Announcements', 'Calendar', 'Study materials']) {
    await button(t);
    await el('article').waitFor();
  }
  await nav('settings');
  await p.getByText('Edit profile').click();
  await el('teacher-settings details input').fill('Ananya');
  const updated = p.waitForResponse((r) => r.url().endsWith('/profile') && r.request().method() === 'PUT');
  await button('Save profile');
  assert((await updated).ok());
  await el('teacher-settings select').selectOption('hi');
  await p.getByText('प्रोफ़ाइल और सेटिंग्स').waitFor();
  await p.reload();
  await p.getByText('प्रोफ़ाइल और सेटिंग्स').waitFor();
  await button('डार्क मोड');
  await shot('hindi');
  for (const [width, height] of [
    [320, 640],
    [412, 915],
    [844, 390],
    [768, 1024],
  ]) {
    await p.setViewportSize({ width, height });
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.querySelector('main').scrollWidth <= document.querySelector('main').clientWidth,
      ),
    );
  }
  await el('teacher-settings select').selectOption('en');
  await button('Sign out');
  await confirm();
  await p.waitForURL('**/login');
  console.log('updates, language, viewports and logout passed');
} catch (e) {
  console.log((await el('body').innerText()).slice(-450));
  throw e;
} finally {
  await browser.close();
}

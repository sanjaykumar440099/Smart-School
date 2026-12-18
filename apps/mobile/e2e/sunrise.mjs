import { chromium } from 'playwright';
import {
  tenant,
  db,
  schoolId,
  id,
  date,
  dayKey,
  host,
  marker,
} from '../../api/scripts/teacher-lab/context.mjs';
import { academicYearId } from '../../api/scripts/teacher-lab/fixtures.mjs';
import { mkdirSync } from 'node:fs';

import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const school = await tenant(),
  browser = await chromium.launch({ channel: 'chrome' });
const dir = resolve('../../docs/sunrise-screens');
mkdirSync(dir, { recursive: true });
const tmp = 'Lab ' + randomUUID().slice(0, 7);
const admin = await browser.newPage({ viewport: { width: 1480, height: 1160 } }),
  rahul = await browser.newPage({ viewport: { width: 390, height: 844 } });
for (const page of [admin, rahul]) {
  page.setDefaultTimeout(25000);
  page.on('dialog', (d) => d.accept());
  page.on('pageerror', (e) => console.log('ERROR', e.message.slice(0, 180)));
  page.on('response', (res) => {
    if (res.status() >= 400 || res.url().includes('/teacher/'))
      console.log(res.status(), new URL(res.url()).pathname);
  });
}
const btn = (p, name) => p.getByRole('button', { name, exact: true }).first().click();
const shot = async (p, name) => {
  await p.waitForTimeout(400);
  await p.screenshot({ path: resolve(dir, name + '.png') });
};
const login = async () => {
  await admin.goto('http://' + host + ':4300/login');
  await admin.locator('#school-email').fill('admin@sunrise.example.test');
  await admin.locator('#school-password').fill(process.env.TIMETABLE_ADMIN_PASSWORD);
  await admin.locator('button[type=submit]').click();
  await admin.locator('tt-daily-routine').waitFor();
};
const mobile = async (p, email, password) => {
  await p.goto('http://' + host + ':8100/login');
  await p.locator('ion-input input').first().fill(email);
  await p.locator('ion-input[type=password] input').fill(password);
  await p.locator('ion-button').first().click();
  await p.locator('.summary').waitFor();
};
const nav = async (key) => {
  await admin.locator('.tt-space nav a[href$="/' + key + '"]').click();
  await admin.locator('.tt-space section').first().waitFor();
};

assert.equal(marker, 'sunrise-timetable-v1');
const sectionId = randomUUID(),
  mappingId = randomUUID(),
  backup = randomUUID(),
  rahulMap = randomUUID();
const account = await db.platformUser.findUniqueOrThrow({ where: { email: 'teacher@example.com' } });
try {
  await school.section.create({ data: { id: sectionId, name: tmp, schoolClassId: id('class7') } });
  await school.staffSubjectAssignment.createMany({
    data: [0, 6, 15].map((i, j) => ({
      id: [rahulMap, mappingId, backup][j],
      sectionId,
      academicYearId,
      subjectId: id('subject0'),
      staffMemberId: id('staff' + i),
    })),
  });
  await login();
  console.log('ADMIN', admin.url());
  await mobile(rahul, 'teacher@example.com', process.env.TEACHER_LAB_PASSWORD);
  await shot(rahul, 'dashboard');
  await admin.locator('aside .nav-group-toggle').first().click();
  await shot(admin, 'admin-start');
  await admin.locator('button.desktop-toggle').click();
  await nav('manage-periods');
  await admin.locator('.timeline div').first().waitFor();
  await shot(admin, 'periods');
  await nav('reports');
  await admin.locator('.slot').first().waitFor();
  await admin.pdf({ path: resolve(dir, 'report.pdf'), landscape: true, format: 'A4', printBackground: true });
  await nav('teacher-timetable');
  await admin.locator('tt-teacher-timetable select').first().selectOption(id('staff0'));
  await admin.locator('.weekday').first().waitFor();
  await shot(admin, 'teacher-week');
  await nav('teacher-workload');
  await admin.locator('meter').first().waitFor();

  await shot(admin, 'workload');
  await nav('class-timetable');
  const real = admin.locator('.filters select');
  await real.nth(1).selectOption(id('class7'));
  await real.nth(2).selectOption(id('section14'));
  await real.nth(3).selectOption(id('tt-plan14'));
  await admin.locator('.slot').first().waitFor();
  await shot(admin, 'published-8a');
  await nav('daily-routine');
  await admin.locator('tt-daily-routine').waitFor();
  console.log('REPORT AND ADMIN SCREENS VERIFIED');
  const day = date(0).getUTCDay() || 7;
  assert(day < 7, 'Run the lab check on a working day');
  const container = admin.locator('tt-daily-routine'),
    fields = container.locator('.fields input');
  await fields.nth(0).fill(tmp);
  await fields.nth(5).fill('08:00');
  await fields.nth(6).fill('16:00');
  await container
    .locator('fieldset button')
    .nth(day - 1)
    .click();
  await btn(admin, '＋ Add period');
  await btn(admin, '＋ Add break');
  const times = container.locator('tbody input[type=time]');
  for (const [i, v] of ['15:05', '15:45', '15:45', '16:00'].entries()) await times.nth(i).fill(v);
  await shot(admin, 'routine');
  await btn(admin, 'Save routine');
  await admin.getByText('Changes saved', { exact: true }).first().waitFor();
  console.log('ROUTINE');
  const r = await school.schoolRoutine.findUniqueOrThrow({
    where: { academicYearId_name: { academicYearId, name: tmp } },
  });
  await nav('class-timetable');
  const filter = admin.locator('.filters select');
  await filter.nth(1).selectOption(id('class7'));
  await filter.nth(2).selectOption(sectionId);

  await filter.nth(4).selectOption(r.id);
  await admin.locator('.filters input:not([type])').fill(tmp);
  await btn(admin, 'Save draft');
  await admin.locator('.slot.blank').first().waitFor();
  const timetable = await school.schoolTimetable.findFirstOrThrow({ where: { name: tmp } });

  const dialog = admin.locator('dialog[open]');
  await admin.locator('.slot.blank').first().click();
  await dialog.locator('select').first().selectOption(id('subject0'));
  await dialog.locator('select').nth(1).selectOption(rahulMap);
  await dialog.locator('input').first().fill('Room 801');
  await shot(admin, 'assignment');
  await btn(dialog, 'Save');
  await dialog.waitFor({ state: 'hidden' });
  await rahul.locator('a[href="/teacher/timetable"]').first().click();
  await rahul.locator('tt-period-card').first().waitFor();
  await shot(rahul, 'actual-day');
  assert(!(await rahul.locator('body').innerText()).includes('Room 801'));
  console.log('DRAFT INVISIBLE');
  await filter.nth(3).selectOption(timetable.id);
  await btn(admin, 'Validate timetable');
  await btn(admin, 'Publish timetable');
  await admin.locator('span.tag').filter({ hasText: 'Published' }).first().waitFor();
  await rahul.reload({ waitUntil: 'domcontentloaded' });
  await rahul
    .getByText(/Room 801/)
    .first()
    .waitFor();
  await shot(rahul, 'today');
  await btn(rahul, 'Weekly');
  await rahul.locator('.week').waitFor();
  await shot(rahul, 'weekly');
  await btn(rahul, 'Today');
  await rahul
    .getByText(/Room 801/)
    .first()
    .waitFor();
  assert.equal(await rahul.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  console.log('PUBLISHED');

  const attendance = rahul.locator('tt-period-card').filter({ hasText: 'Room 116' }).first();
  await attendance.locator('button').click();
  await attendance.locator('a[href*="/teacher/attendance"]').first().click();
  await rahul.locator('teacher-attendance section').first().waitFor();
  const att = { sectionId: id('section15'), attendanceDate: date(0) };
  if (!(await school.studentAttendance.count({ where: att }))) {
    await btn(rahul, 'Mark remaining present');
    await btn(rahul, 'Save attendance');
    const done = rahul.waitForResponse(
      (res) => res.url().endsWith('/teacher/attendance') && res.request().method() === 'POST',
    );
    await rahul.locator('ion-alert button:last-child').click();
    assert((await done).ok());
  }
  assert.equal(await school.studentAttendance.count({ where: { ...att, markedBy: account.id } }), 20);
  console.log('ATTENDANCE VERIFIED');
  await nav('substitute-teachers');
  const choose = admin.locator('tt-teacher-timetable select');
  await choose.nth(0).selectOption(sectionId);
  const lesson = await school.schoolTimetableEntry.findFirstOrThrow({
    where: { timetableId: timetable.id, dayOfWeek: day, room: 'Room 801' },
  });
  await choose.nth(1).selectOption(lesson.id);
  await choose.nth(2).selectOption(id('staff6'));
  await admin.locator('tt-teacher-timetable input:not([type])').fill('Training');
  await btn(admin, 'Save');
  await admin.getByText('Changes saved', { exact: true }).first().waitFor();
  await shot(admin, 'substitute');
  await rahul.goto('http://' + host + ':8100/teacher/timetable', { waitUntil: 'domcontentloaded' });
  await rahul
    .locator('tt-period-card')
    .filter({ hasText: 'Room 801' })
    .getByText('Cancelled', { exact: true })
    .waitFor();
  await rahul.locator('a[href="/teacher/settings"]').first().click();
  await rahul.locator('teacher-settings select').first().selectOption('hi');
  await rahul.locator('a[href="/teacher/timetable"]').first().click();
  await rahul.locator('.counts').waitFor();
  assert.match(await rahul.locator('h1').innerText(), /[\u0900-\u097F]/);
  await shot(rahul, 'teacher-hi');
  await admin.locator('select.language').selectOption('hi');
  await admin
    .locator('.tt-space h1')
    .filter({ hasText: /[\u0900-\u097F]/ })
    .waitFor();
  assert.match(await admin.locator('.tt-space h1').innerText(), /[\u0900-\u097F]/);
  await shot(admin, 'admin-hi');
  await admin.setViewportSize({ width: 390, height: 844 });
  await admin.waitForTimeout(450);
  await shot(admin, 'admin-mobile');
  assert(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  console.log('HINDI AND RESPONSIVENESS PASS');
} catch (e) {
  console.log(String(e).slice(0, 580), await admin.locator('.notice').allTextContents());
  for (const p of [admin, rahul]) console.log(p.url(), (await p.locator('body').innerText()).slice(-260));
  throw e;
} finally {
  await browser.close();
  await school.$transaction(async (tx) => {
    const ids = (await tx.schoolTimetable.findMany({ where: { name: tmp, sectionId } })).map((x) => x.id);
    if (ids.length) {
      await tx.schoolTimetableSubstitution.deleteMany({ where: { entry: { timetableId: { in: ids } } } });
      await tx.schoolTimetable.deleteMany({ where: { id: { in: ids } } });
    }
    await tx.schoolRoutine.deleteMany({ where: { name: tmp } });

    await tx.staffSubjectAssignment.deleteMany({ where: { sectionId } });
    await tx.section.deleteMany({ where: { id: sectionId } });
  });
  await Promise.all([school.$disconnect(), db.$disconnect()]);
}

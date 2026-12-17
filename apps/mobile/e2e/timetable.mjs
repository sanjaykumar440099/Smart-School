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
import { uid, academicYearId } from '../../api/scripts/teacher-lab/fixtures.mjs';
import { readFileSync, mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
const school = await tenant(),
  browser = await chromium.launch({ channel: 'chrome' });
const dir = resolve('../../docs/timetable-screens');
mkdirSync(dir, { recursive: true });
const tmp = 'Lab ' + randomUUID().slice(0, 7);
const admin = await browser.newPage({ viewport: { width: 1480, height: 1160 } }),
  rahul = await browser.newPage({ viewport: { width: 390, height: 844 } }),
  other = await browser.newPage({ viewport: { width: 360, height: 800 } });
for (const page of [admin, rahul, other]) {
  page.setDefaultTimeout(12000);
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
  await admin.locator('#school-email').fill('schedule-admin@example.test');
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
const sectionId = id('section14'),
  oldId = id('tt-plan14'),
  mappingId = randomUUID();
const old = await school.schoolTimetable.findUniqueOrThrow({ where: { id: oldId, status: 'PUBLISHED' } });
const att = { sectionId: id('section15'), attendanceDate: date(0) };
const initial = await school.studentAttendance.count({ where: att });
let archived = false,
  savedAttendance = false;
try {
  await login();
  console.log('ADMIN', admin.url());
  await mobile(rahul, 'teacher@example.com', process.env.TEACHER_LAB_PASSWORD);
  await shot(rahul, 'dashboard');
  await admin.locator('aside .nav-group-toggle').first().click();
  await shot(admin, 'admin-start');
  await admin.locator('button.desktop-toggle').click();
  await nav('manage-periods');
  await admin.locator('.timeline div').first().waitFor();
  await nav('reports');
  await admin.locator('.slot').first().waitFor();
  await admin.pdf({path:resolve(dir,'report.pdf'),landscape:true,format:'A4',printBackground:true});
  await nav('teacher-timetable');
  await admin.locator('tt-teacher-timetable select').first().selectOption(id('staff0'));
  await admin.locator('.weekday').first().waitFor();
  await shot(admin,'teacher-week');
  await nav('teacher-workload');
  await admin.locator('meter').first().waitFor();
  await nav('teacher-availability');
  const availability=admin.locator('tt-teacher-timetable');
  await availability.locator('select').first().selectOption(sectionId);
  await availability.locator('select').nth(1).selectOption(id('subject0'));
  await availability.locator('input[type=time]').first().fill('09:45');
  await availability.locator('input[type=time]').last().fill('10:30');
  await btn(admin,'Check availability');
  await availability.locator('.tag').first().waitFor();
  await nav('assign-teachers');
  await admin.locator('.slot').first().waitFor();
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
  if (day < 6) await container.locator('fieldset button').nth(day).click();
  await btn(admin, '＋ Add period');
  await btn(admin, '＋ Add period');
  await btn(admin, '＋ Add break');
  const times = container.locator('tbody input[type=time]');
  for (const [i, v] of ['08:15', '09:00', '15:05', '15:45', '15:45', '16:00'].entries())
    await times.nth(i).fill(v);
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
  await admin.locator('.slot').first().waitFor();
  await shot(admin, 'class-week');
  await filter.nth(3).selectOption('');
  await filter.nth(4).selectOption(r.id);
  await admin.locator('.filters input:not([type])').fill(tmp);
  await btn(admin, 'Save draft');
  await admin.locator('.slot.blank').first().waitFor();
  const timetable = await school.schoolTimetable.findFirstOrThrow({ where: { name: tmp } });
  await admin.locator('summary').first().click();
  await btn(admin, 'Suggest assignments');
  await admin.locator('.proposed').first().waitFor();
  await btn(admin, 'Discard');
  const dialog = admin.locator('dialog[open]');
  await admin.locator('.slot.blank').first().click();
  await dialog.locator('select').first().selectOption(id('subject0'));
  assert(await dialog.locator('option[value="' + id('mapping14-0') + '"]').isDisabled());
  await dialog
    .getByText(/Rahul Sharma.*Teacher already booked/)
    .last()
    .waitFor({ state: 'attached' });
  console.log('TEACHER CONFLICT BLOCKED');
  const faculty = (14 + day) % 20;
  await dialog
    .locator('select')
    .first()
    .selectOption(id('subject' + (faculty % 10)));
  await dialog
    .locator('select')
    .nth(1)
    .selectOption(id('tt-mapping-' + [14, faculty, faculty % 10].join('-')));
  await btn(dialog, 'Save');
  await dialog.waitFor({ state: 'hidden' });
  await admin.locator('tbody tr').nth(1).locator('.slot.blank').first().click();
  await dialog.locator('select').first().selectOption(id('subject0'));
  await dialog.locator('select').nth(1).selectOption(id('mapping14-0'));
  await dialog.locator('input').first().fill('Room 801');
  await shot(admin, 'assignment');
  await btn(dialog, 'Save');
  await dialog.waitFor({ state: 'hidden' });
  if (day < 6) {
    await btn(admin, 'Copy day');
    await btn(admin, 'Save assignments');
    await admin.locator('.proposed').first().waitFor({ state: 'hidden' });
    if (await admin.locator('.slot.blank').count()) {
      await btn(admin, 'Suggest assignments');
      await btn(admin, 'Save assignments');
      await admin.locator('.slot.blank').first().waitFor({ state: 'hidden' });
    }
  }
  const download = admin.waitForEvent('download');
  await btn(admin, 'Export Excel');
  assert((await download).suggestedFilename().endsWith('.xml'));
  console.log('AUTO, COPY, BULK, EXCEL');
  await btn(admin, 'Validate timetable');
  await admin.locator('.notice.bad').first().waitFor();
  await rahul.locator('a[href="/teacher/timetable"]').first().click();
  await rahul.locator('tt-period-card').first().waitFor();
  assert(!(await rahul.locator('body').innerText()).includes('Room 801'));
  console.log('DRAFT INVISIBLE, VERSION BLOCKED');
  await filter.nth(3).selectOption(oldId);
  await btn(admin, 'Archive');
  archived = true;
  await admin.locator('span.tag').filter({ hasText: 'Archived' }).first().waitFor();
  await filter.nth(3).selectOption(timetable.id);
  await btn(admin, 'Validate timetable');
  await btn(admin, 'Publish timetable');
  await admin.locator('span.tag').filter({ hasText: 'Published' }).first().waitFor();
  await admin.locator('aside button[aria-label]').last().click();
  await admin.waitForURL('**/login');
  await rahul.reload();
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
  assert.equal(
    await rahul.locator('teacher-attendance select').first().inputValue(),
    id('mapping15-' + ((day + 3) % 2)),
  );
  if (!initial) {
    await btn(rahul, 'Mark remaining present');
    await btn(rahul, 'Save attendance');
    const done = rahul.waitForResponse(
      (res) => res.url().endsWith('/teacher/attendance') && res.request().method() === 'POST',
    );
    await rahul.locator('ion-alert button:last-child').click();
    assert((await done).ok());
    savedAttendance = true;
    assert.equal(await school.studentAttendance.count({ where: { ...att, markedBy: uid(0) } }), 20);
    console.log('20 ATTENDANCE RECORDS VERIFIED');
  } else throw Error('The lab attendance slot already has data');
  await school.staffSubjectAssignment.create({
    data: {
      id: mappingId,
      academicYearId,
      sectionId,
      subjectId: id('subject0'),
      staffMemberId: id('staff9'),
    },
  });
  await login();
  await nav('substitute-teachers');
  const choose = admin.locator('tt-teacher-timetable select');
  await choose.nth(0).selectOption(sectionId);
  const lesson = await school.schoolTimetableEntry.findFirstOrThrow({
    where: { timetableId: timetable.id, dayOfWeek: day, room: 'Room 801' },
  });
  await choose.nth(1).selectOption(lesson.id);
  await choose.nth(2).selectOption(id('staff9'));
  await admin.locator('tt-teacher-timetable input:not([type])').fill('Training');
  await btn(admin, 'Save');
  await admin.getByText('Changes saved', { exact: true }).first().waitFor();
  await shot(admin, 'substitute');
  await rahul.goto('http://' + host + ':8100/teacher/timetable');
  await rahul
    .locator('tt-period-card')
    .filter({ hasText: 'Room 801' })
    .getByText('Cancelled', { exact: true })
    .waitFor();
  const state = JSON.parse(readFileSync(homedir() + '/.' + marker + '.json', 'utf8'));
  await mobile(other, 'teacher10@teacher-lab.example.test', state.secondary);
  await other.locator('a[href="/teacher/timetable"]').first().click();
  await other
    .locator('tt-period-card')
    .filter({ hasText: 'Room 801' })
    .getByText('Substitute teacher', { exact: true })
    .waitFor();
  await shot(other, 'cover');
  console.log('BOTH SCHEDULES VERIFIED');
  await other.locator('a[href="/teacher/settings"]').first().click();
  await other.locator('teacher-settings select').first().selectOption('hi');
  await other.locator('a[href="/teacher/timetable"]').first().click();
  await other.locator('.counts').waitFor();
  assert.match(await other.locator('h1').innerText(), /[\u0900-\u097F]/);
  await shot(other, 'teacher-hi');
  await admin.locator('select.language').selectOption('hi');
  await admin.waitForTimeout(300);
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
    await tx.staffSubjectAssignment.deleteMany({ where: { id: mappingId } });
    if (archived)
      await tx.schoolTimetable.update({
        where: { id: oldId },
        data: {
          status: old.status,
          updatedBy: old.updatedBy,
          updatedAt: old.updatedAt,
          archivedAt: old.archivedAt,
        },
      });
    if (!initial && savedAttendance)
      await tx.studentAttendance.deleteMany({ where: { ...att, markedBy: uid(0), status: 'PRESENT' } });
  });
  await Promise.all([school.$disconnect(), db.$disconnect()]);
}

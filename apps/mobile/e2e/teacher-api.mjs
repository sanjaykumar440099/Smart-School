import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { homedir } from 'node:os';
import { randomBytes } from 'node:crypto';
import assert from 'node:assert/strict';

const files = readdirSync(homedir()).filter((x) => /^\.smart-school-teacher-demo-[a-f0-9-]+\.json$/.test(x));
assert.equal(files.length, 1);
const accounts = JSON.parse(readFileSync(join(homedir(), files[0]), 'utf8'));
const user = accounts[4];
assert.equal(user.email, 'maple.teacher5@example.test');
async function call(path, token, body, origin = 'maple-grove-demo.localhost') {
  return fetch('http://127.0.0.1:3000/api/v1/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      Origin: 'http://' + origin + ':8100',
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
}
async function login(account) {
  const res = await call('auth/school/login', null, account);
  assert.equal(res.status, 200);
  return res.json();
}
const other = await login(accounts[1]);
const first = await login(user);
const overview = 'school/teacher/overview';
const { assignments } = await (await call(overview, other.accessToken)).json();
const { academicYearId, sectionId } = assignments[0];
const query = new URLSearchParams({ academicYearId, sectionId, date: new Date().toISOString().slice(0, 10) });
assert.equal((await call('school/teacher/attendance/roster?' + query, first.accessToken)).status, 404);
assert.equal((await call(overview, first.accessToken, null, 'green-valley-school.localhost')).status, 401);
assert.equal((await call(overview)).status, 401);
const change = (token, currentPassword, newPassword) =>
  call('auth/school/change-password', token, { currentPassword, newPassword });
assert.equal((await change(first.accessToken, user.password, '1234567')).status, 400);
assert.equal((await change(first.accessToken, user.password, user.password)).status, 400);
const temporary = randomBytes(21).toString('base64url');
assert.equal((await change(first.accessToken, user.password, temporary)).status, 200);
try {
  assert.equal((await call('auth/school/refresh', null, { refreshToken: first.refreshToken })).status, 401);
} finally {
  const next = await login({ email: user.email, password: temporary });
  assert.equal((await change(next.accessToken, temporary, user.password)).status, 200);
}
const restored = await login(user);
for (const session of [other, restored])
  await call('auth/school/logout', null, { refreshToken: session.refreshToken });
console.log(
  'Assignment isolation, tenant isolation, password validation, rotation and refresh revocation passed',
);

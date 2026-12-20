import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { db } from './teacher-lab/context.mjs';

const host = 'green-valley-school.localhost';
const endpoint = 'http://127.0.0.1:3000/api/v1/';
const sections = [
  ['main', 'Main', 'मुख्य', 'house-door', ['dashboard']],
  ['people', 'People', 'लोग', 'people', ['gv.admit', 'students', 'staff']],
  [
    'academics',
    'Academics',
    'शिक्षा',
    'book',
    ['academics', 'timetable', 'attendance', 'learning', 'examinations'],
  ],
  ['finance', 'Finance', 'वित्त', 'bank', ['fees']],
  [
    'operations',
    'Operations',
    'संचालन',
    'briefcase',
    ['library', 'transport', 'inventory'],
  ],
  [
    'communication',
    'Communication',
    'संचार',
    'megaphone',
    ['communications', 'website'],
  ],
  [
    'administration',
    'Administration',
    'प्रशासन',
    'gear',
    ['analytics', 'billing', 'settings'],
  ],
];
const token = { accessToken: '' };
async function request(path, body, method = body ? 'POST' : 'GET') {
  const response = await fetch(endpoint + path, {
    method,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
    headers: {
      'content-type': 'application/json',
      ...(token.accessToken
        ? { authorization: 'Bearer ' + token.accessToken }
        : {}),
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw Error(path + ' returned ' + response.status);
  return response.status === 204 ? null : response.json();
}
try {
  const domain = await db.schoolDomain.findUniqueOrThrow({
    where: { hostname: host },
    include: { school: true },
  });
  const school = domain.schoolId;
  assert(
    domain.verifiedAt &&
      domain.school.name === 'Green Valley School' &&
      domain.school.status === 'ACTIVE',
  );
  const role = await db.schoolRole.findFirstOrThrow({
    where: { schoolId: school, code: 'SCHOOL_ADMIN' },
  });
  const password =
    process.env.LOCAL_NAV_ADMIN_PASSWORD ||
    JSON.parse(
      readFileSync(homedir() + '/.smart-school-builder-local.json', 'utf8'),
    ).admin;
  const auth = await request('auth/platform/login', {
    email: process.env.LOCAL_NAV_ADMIN_EMAIL || 'builder-admin@example.test',
    password,
  });
  token.accessToken = auth.accessToken;
  try {
    const base = 'platform/navigation/';
    const { revision, menus, policy, routes } = await request(base + 'menus');
    const [local] =
      await db.$queryRaw`SELECT revision, menus, policy FROM "SchoolNavigation" WHERE id=1`;
    assert.deepEqual(
      { revision, menus, policy },
      local,
      'Local API must match the development database',
    );
    const ensure = (key, label, hindi, icon, route = '') => {
      const existing = menus.find((m) => m.key === key);
      if (existing) {
        assert.deepEqual(existing.schools, [school]);
        assert.equal(existing.route, route);
        return;
      }
      menus.push({
        key,
        label,
        hindi,
        icon,
        route,
        parent: '',
        type: route ? 'ROUTE' : 'SECTION_HEADER',
        module: route ? 'admissions' : '',
        permissions: route ? ['school:students:manage'] : [],
        description: '',
        descriptionHi: '',
        badge: '',
        color: 'blue',
        enabled: true,
        show: true,
        expanded: false,
        archived: false,
        plans: [],
        roles: [],
        schools: [school],
        overrides: {},
      });
    };
    const layout = { sections: {}, icons: {} };
    for (const [key, label, hindi, icon, items] of sections) {
      const heading = 'gv.section.' + key;
      ensure(heading, label, hindi, icon);
      for (const item of items) layout.sections[item] = heading;
    }
    ensure(
      'gv.admit',
      'New admission',
      'नया प्रवेश',
      'person-plus',
      'students.new',
    );
    function assignIcons(prefix, entries) {
      for (const [key, icon] of Object.entries(entries))
        layout.icons[prefix + '.' + key] = icon;
    }
    assignIcons('timetable', {
      'daily-routine': 'clock',
      'manage-periods': 'grid',
      'class-timetable': 'calendar3',
      'teacher-timetable': 'person-badge',
      'assign-teachers': 'person-plus',
      'teacher-availability': 'calendar-check',
      'substitute-teachers': 'people',
      'teacher-workload': 'briefcase',
      reports: 'bar-chart',
    });
    assignIcons('website', {
      dashboard: 'grid',
      appearance: 'star',
      header: 'window',
      'result-settings': 'journal-check',
      menus: 'clipboard',
      banners: 'window',
      sections: 'grid',
      pages: 'file-text',
      principal: 'person',
      history: 'clock',
      vision: 'star',
      academics: 'book',
      admissions: 'mortarboard',
      facilities: 'building',
      faculty: 'people-fill',
      albums: 'folder',
      media: 'window',
      news: 'megaphone',
      events: 'calendar-event',
      notices: 'bell',
      achievements: 'award',
      testimonials: 'people',
      statistics: 'bar-chart',
      downloads: 'folder',
      disclosures: 'file-text',
      links: 'globe2',
      footer: 'window',
      social: 'people',
      contact: 'person-badge',
      admission: 'person-plus',
      enquiries: 'clipboard',
      seo: 'gear',
      preview: 'window',
      publish: 'globe2',
    });
    policy.presentation ??= {};
    policy.presentation[school] ??= layout;
    const draft = { revision, menus, policy };
    const preview = await request(base + 'preview', {
      school,
      role: role.id,
      draft,
    });
    const flatten = (nodes) =>
      nodes.flatMap((n) => [n, ...flatten(n.children)]);
    const links = flatten(preview.tree)
      .filter((n) => n.route)
      .map((n) => n.route);
    assert.deepEqual(
      links.sort(),
      routes.map((r) => r.key).sort(),
      'Check assignments, access term and route coverage before saving',
    );
    if (
      revision === local.revision &&
      JSON.stringify(menus) === JSON.stringify(local.menus) &&
      JSON.stringify(policy) === JSON.stringify(local.policy)
    ) {
      console.log('Already configured at revision', revision);
    } else {
      const saved = await request(
        base + 'menus/reorder',
        {
          revision,
          draft: { menus, policy },
          reason:
            'Green Valley development ERP sections and new admission shortcut',
        },
        'PUT',
      );
      console.log('Saved revision', saved.revision);
    }
    console.log('Authorized destinations', links.length);
  } finally {
    await request('auth/platform/logout', { refreshToken: auth.refreshToken });
  }
} finally {
  await db.$disconnect();
}

import { describe, it, expect } from 'vitest';
import { resolve, validate, entitlements, type Tenant } from './policy.js';
import type { Menu, Config } from './models.js';
const m: Menu = {
  key: 'students',
  label: 'Students',
  hindi: 'विद्यार्थी',
  parent: '',
  module: 'admissions',
  icon: 'people',
  type: 'ROUTE',
  route: 'students',
  enabled: true,
  expanded: false,
  show: true,
  archived: false,
  plans: [],
  roles: [],
  schools: [],
  overrides: {},
  permissions: [],
  color: 'blue',
  badge: '',
  description: '',
  descriptionHi: '',
};
const c: Config = {
  revision: 1,
  menus: [m],
  policy: { plans: {}, schools: {} },
};
const s: Tenant = {
  id: 'a',
  status: 'ACTIVE',
  subscription: {
    status: 'ACTIVE',
    startsAt: new Date(0),
    endsAt: null,
    trialEndsAt: null,
    planId: 'p',
  },
  modules: [
    { moduleCode: 'admissions', enabled: true, module: { isAvailable: true } },
  ],
};
const role = { id: 'r', code: 'PRINCIPAL' },
  permissions = ['school:students:read'];
const catalog = {
  roles: [role],
  modules: ['admissions'],
  permissions,
  plans: [{ id: 'p' }],
  schools: [s],
};
const check = (menus: Menu[]) => validate({ ...c, menus }, catalog);
const group: Menu = { ...m, type: 'GROUP', route: '', key: 'academics' };
describe('School ERP sidebar', () => {
  it('groups authorized roots only in the selected school and validates icons', () => {
    const header: Menu = { ...group, key: 'people', type: 'SECTION_HEADER' };
    const layout = {
      sections: { students: 'people' },
      icons: { students: 'person' },
    };
    const config = {
      ...c,
      menus: [m, header],
      policy: { ...c.policy, presentation: { a: layout } },
    };
    validate(config, catalog);
    const tree = (id: string, grants = permissions) =>
      resolve(config, { ...s, id }, role, grants).tree;
    expect(tree('a').map((n) => n.key)).toEqual(['people', 'students']);
    expect(tree('a')[1].icon).toBe('person');
    expect(tree('b').map((n) => n.icon)).toEqual(['people']);
    expect(tree('a', [])).toEqual([]);
    layout.icons.students = 'unknown';
    expect(() => validate(config, catalog)).toThrow();
  });
  it('validates registered keys', () => expect(() => check([m])).not.toThrow());
  it.each([
    { route: 'https://other' },
    { icon: '<svg>' },
    { hindi: '' },
    { parent: 'orphan' },
    { module: 'bad' },
    { roles: ['fake'] },
    { permissions: ['absent'] },
  ])('rejects invalid metadata %o', (patch) =>
    expect(() => check([{ ...m, ...patch }])).toThrow(),
  );
  it('rejects a cycle and duplicate keys', () => {
    expect(() => check([{ ...group, parent: group.key }])).toThrow();
    expect(() => check([m, m])).toThrow();
  });
  it('enforces depth and preserves order', () => {
    const list = [
      group,
      { ...group, key: 'b', parent: group.key },
      { ...m, parent: 'b' },
    ];
    check(list);
    expect(
      resolve({ ...c, menus: list }, s, role, permissions).tree[0].children[0]
        .children[0].route,
    ).toBe('students');
    expect(() =>
      check([
        ...list.slice(0, 2),
        { ...group, key: 'd', parent: 'b' },
        { ...m, parent: 'd' },
      ]),
    ).toThrow();
  });
  it('never allows presentation rules to grant access', () =>
    expect(
      resolve(
        { ...c, menus: [{ ...m, overrides: { a: 'ALLOW' } }] },
        s,
        role,
        [],
      ).tree,
    ).toEqual([]));
  it('keeps hidden-only access independent', () => {
    const o = resolve(
      { ...c, menus: [{ ...m, show: false }] },
      s,
      role,
      permissions,
    );
    expect(o.tree).toEqual([]);
    expect(o.allowed).toContain('students');
  });
  it('respects denied modules even for allow overrides', () =>
    expect(
      entitlements(s, {
        plans: { p: ['admissions'] },
        schools: { a: { admissions: 'ALLOW' } },
      }),
    ).not.toContain('admissions'));
  it('isolates school restrictions', () =>
    expect(
      entitlements(s, { plans: {}, schools: { b: { admissions: 'DENY' } } }),
    ).toContain('admissions'));
  it('rejects expired plans', () =>
    expect(
      entitlements(
        {
          ...s,
          subscription: {
            status: 'ACTIVE',
            startsAt: new Date(0),
            endsAt: new Date(1),
            trialEndsAt: null,
            planId: 'p',
          },
        },
        c.policy,
      ),
    ).toEqual([]));
  it('removes empty parents and separators', () =>
    expect(
      resolve(
        { ...c, menus: [group, { ...m, type: 'DIVIDER', route: '' }] },
        s,
        role,
        permissions,
      ).tree,
    ).toEqual([]));
});

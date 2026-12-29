import { describe, expect, it } from 'vitest';
import { registrationMenus } from './registration-menus.js';
import { resolve } from '../navigation/policy.js';
import type { Menu } from '../navigation/models.js';

const modules = ['dashboard', 'admissions'];
const visible = (menus: Menu[], id: string) => resolve(
  { revision: 1, menus, policy: { plans: {}, schools: {} } },
  { id, status: 'ACTIVE', subscription: null, modules: modules.map(moduleCode => ({
    moduleCode, enabled: true, module: { isAvailable: true },
  })) },
  { id: 'admin', code: 'SCHOOL_ADMIN' },
  ['school:dashboard:read', 'school:students:manage'],
).tree.map(m => m.route);

describe('standard menus at school registration', () => {
  it('isolates custom links and reuses standard links across new schools', () => {
    const original = registrationMenus([], 'first', modules).map(m => ({
      ...m, key: 'custom.' + m.route, label: 'Custom', roles: ['admin'],
    }));
    const added = registrationMenus(original, 'second', modules);
    const next = registrationMenus(added, 'third', modules);
    expect(next).toHaveLength(4);
    expect(visible(next, 'first')).toEqual(visible(original, 'first'));
    expect(visible(next, 'unrelated')).toEqual([]);
    expect(visible(next, 'second')).toEqual(['dashboard', 'students.new']);
    expect(visible(next, 'third')).toEqual(['dashboard', 'students.new']);
    expect(registrationMenus(next, 'third', modules)).toBe(next);
    expect(original[0].schools).toEqual(['first']);
    expect(next.find(m => m.key === 'standard.dashboard')?.roles).toEqual([]);
  });

  it('inherits global links and respects disabled, denied and unavailable destinations', () => {
    const global = registrationMenus([], 'first', modules).map(m => ({ ...m, schools: [] }));
    expect(registrationMenus(global, 'second', modules)).toBe(global);
    expect(registrationMenus([], 'second', [])).toEqual([]);
    const disabled = global.map(m => ({ ...m, enabled: false }));
    expect(visible(registrationMenus(disabled, 'second', modules), 'second')).toEqual([]);
    const denied = global.map(m => ({ ...m, overrides: { second: 'DENY' as const } }));
    expect(visible(registrationMenus(denied, 'second', modules), 'second')).toEqual([]);
  });
});

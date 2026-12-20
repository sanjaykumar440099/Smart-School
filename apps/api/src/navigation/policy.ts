import { BadRequestException } from '@nestjs/common';
import { routes, icons } from './registry.js';
import type { Config, NavNode, Policy } from './models.js';
export interface Catalog {
  plans: { id: string }[];
  schools: { id: string }[];
  roles: { id: string }[];
  permissions: string[];
  modules: string[];
}
export function validate(c: Config, x: Catalog) {
  const reject = (s: string): never => {
    throw new BadRequestException(s);
  };
  const ids = (a: { id: string }[]) => a.map((i) => i.id);
  const list = (v: string[], valid: string[]) =>
    Array.isArray(v) &&
    v.every((i) => valid.includes(i)) &&
    new Set(v).size === v.length;
  const record = (v: object) =>
    !!v && typeof v === 'object' && !Array.isArray(v);
  const overrides = (v: Record<string, string>, valid: string[]) =>
    record(v) &&
    Object.entries(v).every(
      ([k, s]) => valid.includes(k) && ['ALLOW', 'DENY'].includes(s),
    );
  if (
    !Array.isArray(c?.menus) ||
    c.menus.length > 500 ||
    !record(c.policy?.plans) ||
    !record(c.policy?.schools)
  )
    reject('Invalid configuration');
  for (const [id, disabled] of Object.entries(c.policy.plans))
    if (!ids(x.plans).includes(id) || !list(disabled, x.modules))
      reject('Unknown plan or module');
  for (const [id, state] of Object.entries(c.policy.schools))
    if (!ids(x.schools).includes(id) || !overrides(state, x.modules))
      reject('Unknown school or module');
  const keys = new Map(c.menus.map((m) => [m?.key, m]));
  const layouts = c.policy.presentation ?? {};
  if (!record(layouts)) reject('Invalid school layouts');
  for (const [id, layout] of Object.entries(layouts)) {
    if (
      !ids(x.schools).includes(id) ||
      !layout ||
      !record(layout.sections) ||
      !record(layout.icons)
    )
      reject('Invalid school layout');
    for (const [key, header] of Object.entries(layout.sections)) {
      if (
        !['ROUTE', 'GROUP'].includes(keys.get(key)?.type ?? '') ||
        keys.get(header)?.type !== 'SECTION_HEADER'
      )
        reject('Invalid school section');
    }
    for (const [key, icon] of Object.entries(layout.icons))
      if (!keys.has(key) || !icons.includes(icon))
        reject('Invalid school icon');
  }
  if (keys.size !== c.menus.length) reject('Duplicate key');
  for (const m of c.menus) {
    if (
      !m ||
      typeof m.key !== 'string' ||
      !/^[a-z][a-z0-9.-]{0,79}$/.test(m.key) ||
      m.key in Object.prototype ||
      typeof m.parent !== 'string' ||
      !['GROUP', 'ROUTE', 'SECTION_HEADER', 'DIVIDER'].includes(m.type)
    )
      reject('Invalid key or type');
    if (
      ![m.label, m.hindi, m.description, m.descriptionHi].every(
        (t) => typeof t === 'string' && t.length <= 240 && !/[<>]/.test(t),
      ) ||
      (m.type !== 'DIVIDER' && (!m.label.trim() || !m.hindi.trim()))
    )
      reject('Provide plain English and Hindi labels');
    if (
      ![m.enabled, m.show, m.archived, m.expanded].every(
        (v) => typeof v === 'boolean',
      ) ||
      !['', 'NEW', 'BETA'].includes(m.badge) ||
      !['blue', 'green', 'orange'].includes(m.color) ||
      (m.icon !== '' && !icons.includes(m.icon))
    )
      reject('Invalid appearance');
    if (
      m.type === 'ROUTE'
        ? !routes.some((r) => r.key === m.route)
        : m.route !== ''
    )
      reject('Invalid route');
    if (
      (m.module !== '' && !x.modules.includes(m.module)) ||
      !list(m.permissions, x.permissions) ||
      !list(m.roles, ids(x.roles)) ||
      !list(m.schools, ids(x.schools)) ||
      !list(m.plans, ids(x.plans)) ||
      !overrides(m.overrides, ids(x.schools))
    )
      reject('Invalid mapping');
    let parent = m.parent;
    for (let depth = 1; parent; depth++) {
      const p = keys.get(parent);
      if (!p || p.type !== 'GROUP' || depth >= 3 || (p.archived && !m.archived))
        throw new BadRequestException(
          'Invalid parent, circular link or more than three levels',
        );
      parent = p.parent;
    }
  }
}
export interface Tenant {
  id: string;
  status: string;
  modules: {
    moduleCode: string;
    enabled: boolean;
    module: { isAvailable: boolean };
  }[];
  subscription: {
    planId: string;
    status: string;
    startsAt: Date;
    endsAt: Date | null;
    trialEndsAt: Date | null;
  } | null;
}
export const tenantSelect = {
  id: true,
  status: true,
  subscription: {
    select: {
      planId: true,
      status: true,
      startsAt: true,
      endsAt: true,
      trialEndsAt: true,
    },
  },
  modules: {
    select: {
      moduleCode: true,
      enabled: true,
      module: { select: { isAvailable: true } },
    },
  },
} as const;
export function entitlements(s: Tenant, p: Policy, simulation?: string) {
  const sub = s.subscription,
    plan = simulation || sub?.planId || '',
    now = Date.now();
  const active =
    s.status === 'ACTIVE' &&
    (simulation ||
      !sub ||
      (['ACTIVE', 'TRIAL'].includes(sub.status) &&
        +sub.startsAt <= now &&
        (!sub.endsAt || +sub.endsAt > now) &&
        (sub.status !== 'TRIAL' ||
          !sub.trialEndsAt ||
          +sub.trialEndsAt > now)));
  const assigned = s.modules
    .filter((m) => m.enabled && m.module.isAvailable)
    .map((m) => m.moduleCode);
  // Website management predates PlatformModule and is a built-in administrator capability.
  assigned.push('website');
  return active
    ? assigned.filter(
        (k) => !p.plans[plan]?.includes(k) && p.schools[s.id]?.[k] !== 'DENY',
      )
    : [];
}
function routeReason(key: string, modules: string[]) {
  const route = routes.find((r) => r.key === key);
  if (!route) return 'Route is not registered';
  if (route.module && !modules.includes(route.module))
    return 'Module unavailable: ' + route.module;
  return route.admin
    ? 'Requires School Admin'
    : 'Missing ' + route.permission.replace('|', ' or ');
}
export function resolve(
  c: Config,
  s: Tenant,
  role: { id: string; code: string },
  permissions: string[],
  simulation?: string,
) {
  const modules = entitlements(s, c.policy, simulation),
    plan = simulation || s.subscription?.planId || '';
  const allowed = routes
    .filter(
      (r) =>
        (!r.module || modules.includes(r.module)) &&
        (r.admin
          ? role.code === 'SCHOOL_ADMIN'
          : r.permission.split('|').some((p) => permissions.includes(p))),
    )
    .map((r) => r.key);
  const hidden: Record<string, string> = {};
  const layout = c.policy.presentation?.[s.id];
  function walk(parent: string): NavNode[] {
    const out: NavNode[] = [];
    for (const m of c.menus.filter((m) => m.parent === parent)) {
      const override = m.overrides[s.id];
      const reason =
        m.archived || !m.enabled || !m.show
          ? 'Disabled or hidden'
          : m.module && !modules.includes(m.module)
            ? 'Module unavailable or subscription inactive'
            : m.plans.length && !m.plans.includes(plan)
              ? 'Plan excluded'
              : override === 'DENY' ||
                  (override !== 'ALLOW' &&
                    m.schools.length &&
                    !m.schools.includes(s.id))
                ? 'School excluded'
                : m.roles.length && !m.roles.includes(role.id)
                  ? 'Role excluded'
                  : m.permissions.some((p) => !permissions.includes(p))
                    ? 'Missing ' +
                      m.permissions
                        .filter((p) => !permissions.includes(p))
                        .join(', ')
                    : m.type === 'ROUTE' && !allowed.includes(m.route)
                      ? routeReason(m.route, modules)
                      : '';
      const children = walk(m.key);
      if (reason || (m.type === 'GROUP' && !children.length)) {
        hidden[m.key] = reason || 'No visible children';
        continue;
      }
      const { key, label, hindi, icon, type, route, expanded, badge, color } =
        m;
      out.push({
        key,
        label,
        hindi,
        icon: layout?.icons[key] ?? icon,
        type,
        route,
        expanded,
        badge,
        color,
        children,
      });
    }
    // Rearrange only authorized roots. A hidden header must never hide its links.
    if (!parent && layout) {
      const headers = out.filter(
        (n) =>
          n.type === 'SECTION_HEADER' &&
          Object.values(layout.sections).includes(n.key),
      );
      const grouped = new Set(headers.map((n) => n.key));
      const sections = headers.flatMap((h) => {
        const members = out.filter((n) => layout.sections[n.key] === h.key);
        return members.length ? [h, ...members] : [];
      });
      const remaining = out.filter(
        (n) => !grouped.has(n.key) && !grouped.has(layout.sections[n.key]),
      );
      out.splice(0, out.length, ...sections, ...remaining);
    }
    const item = (n?: NavNode) => n?.type === 'GROUP' || n?.type === 'ROUTE';
    return out.filter(
      (n, i) =>
        item(n) ||
        (item(out[i + 1]) && (n.type === 'SECTION_HEADER' || item(out[i - 1]))),
    );
  }
  const tree = walk('');
  const visible = (items: NavNode[]): string[] =>
    items.flatMap((i) => [i.key, ...visible(i.children)]);
  const keys = new Set(visible(tree));
  for (const m of c.menus)
    if (!keys.has(m.key) && !hidden[m.key])
      hidden[m.key] = 'Hidden ancestor or empty section';
  return { tree, hidden, allowed, modules };
}

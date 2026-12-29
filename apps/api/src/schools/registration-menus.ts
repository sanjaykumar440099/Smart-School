import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@smart-school/database-clients/platform';
import type { Config, Menu } from '../navigation/models.js';

// These standard destinations can exist only as another school's custom links.
// Never copy tenant labels, permissions, or presentation into a new school.
const defaults = [
  { route: 'dashboard', module: 'dashboard', label: 'Dashboard', hindi: 'डैशबोर्ड', icon: 'house-door' },
  { route: 'students.new', module: 'admissions', label: 'New admission', hindi: 'नया प्रवेश', icon: 'person-plus' },
];

export function registrationMenus(menus: Menu[], schoolId: string, modules: string[]): Menu[] {
  let result = menus;
  for (const entry of defaults) {
    if (!modules.includes(entry.module)) continue;
    const key = 'standard.' + entry.route;
    const links = result.filter(m => m.type === 'ROUTE' && m.route === entry.route);
    // A global entry (including a disabled one) is already governed by Super Admin.
    if (links.some(m => !m.schools.length || m.schools.includes(schoolId) || m.overrides[schoolId])) continue;
    if (links.length && !links.some(m => m.enabled && m.show && !m.archived)) continue;
    const existing = result.find(m => m.key === key);
    if (existing) {
      if (!links.includes(existing) || existing.archived || !existing.enabled || !existing.show) continue;
      result = result.map(m => m === existing ? { ...m, schools: [...m.schools, schoolId] } : m);
      continue;
    }
    const item: Menu = {
      ...entry, key, type: 'ROUTE', parent: '', description: '', descriptionHi: '',
      enabled: true, show: true, archived: false, expanded: false, schools: [schoolId],
      roles: [], permissions: [], plans: [], overrides: {}, badge: '', color: 'blue',
    };
    const index = result.findIndex(m => m.key === (entry.route === 'dashboard' ? 'dashboard' : 'students'));
    result = result.slice();
    result.splice(index < 0 && entry.route !== 'dashboard' ? result.length : index + 1, 0, item);
  }
  return result;
}

export async function assignStandardMenus(
  tx: Prisma.TransactionClient, schoolId: string, actor: string, modules: string[],
) {
  const [config] = await tx.$queryRaw<Pick<Config, 'menus'>[]>`SELECT menus FROM "SchoolNavigation" WHERE id=1 FOR UPDATE`;
  if (!config) throw new ConflictException('School navigation has not been initialized.');
  const menus = registrationMenus(config.menus, schoolId, modules);
  if (menus === config.menus) return;
  if (menus.length > 500) throw new ConflictException('School navigation has reached its menu limit.');
  await tx.$executeRaw`UPDATE "SchoolNavigation" SET menus=${JSON.stringify(menus)}::jsonb,
    revision=revision+1, "updatedAt"=now() WHERE id=1`;
  await tx.$executeRaw`INSERT INTO "NavigationRevision"(revision, actor, action, reason, snapshot)
    SELECT revision, ${actor}::uuid, 'school.register', 'Assign standard school menus', to_jsonb(n)
    FROM "SchoolNavigation" n WHERE id=1`;
}

import { ConflictException } from '@nestjs/common';
import type { Prisma } from '@smart-school/database-clients/platform';
import { routes } from '../navigation/registry.js';

// Only built-in routes are trusted. Editable menu metadata cannot grant permissions.
export function menuPermissions(moduleCode: string) {
  if (!moduleCode) return [];
  return [...new Set(routes
    .filter(route => route.module === moduleCode && !route.admin && route.permission)
    .map(route => route.permission.split('|')[0]))];
}

export async function grantModuleMenus(
  tx: Pick<Prisma.TransactionClient, 'schoolRole' | 'permission' | 'rolePermission'>,
  schoolId: string,
  moduleCode: string,
) {
  const codes = menuPermissions(moduleCode);
  if (!codes.length) return [];
  const role = await tx.schoolRole.findUnique({
    where: { schoolId_code: { schoolId, code: 'SCHOOL_ADMIN' } },
    select: { id: true, isSystem: true },
  });
  if (!role?.isSystem) throw new ConflictException('System School Admin role unavailable.');
  const permissions = await tx.permission.findMany({
    where: { code: { in: codes } },
    select: { id: true, code: true },
  });
  if (permissions.length !== codes.length) throw new ConflictException('Module permissions are missing from the catalog.');
  const added = await tx.rolePermission.createManyAndReturn({
    data: permissions.map(p => ({ roleId: role.id, permissionId: p.id })),
    skipDuplicates: true,
    select: { permissionId: true },
  });
  return permissions.filter(p => added.some(a => a.permissionId === p.id)).map(p => p.code);
}

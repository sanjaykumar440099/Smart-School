import { ForbiddenException } from '@nestjs/common';
import type { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { entitlements, tenantSelect } from './policy.js';
import type { Policy } from './models.js';
export async function effectiveModules(
  db: PlatformPrismaService,
  schoolId: string,
) {
  const [s, rows] = await Promise.all([
    db.school.findUnique({ where: { id: schoolId }, select: tenantSelect }),
    db.$queryRaw<
      { policy: Policy }[]
    >`SELECT policy FROM "SchoolNavigation" WHERE id=1`,
  ]);
  return s && rows[0] ? entitlements(s, rows[0].policy) : [];
}
export async function checkModule(
  db: PlatformPrismaService,
  schoolId: string,
  code: string,
) {
  if (!(await effectiveModules(db, schoolId)).includes(code))
    throw new ForbiddenException({
      code: 'MODULE_NOT_ENABLED',
      message: 'This module is unavailable.',
    });
}

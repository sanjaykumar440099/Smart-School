import { CanActivate, ExecutionContext, ForbiddenException, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import type { AuthenticatedSchoolRequest } from './school-access-token.guard.js';

const REQUIRED_PERMISSIONS = 'smart-school:required-permissions';
const REQUIRED_MODULE = 'smart-school:required-module';

export const RequirePermissions = (...permissions: string[]) => SetMetadata(REQUIRED_PERMISSIONS, permissions);
export const RequireModule = (moduleCode: string) => SetMetadata(REQUIRED_MODULE, moduleCode);

@Injectable()
export class SchoolPermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PlatformPrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const requiredModule = this.reflector.getAllAndOverride<string>(REQUIRED_MODULE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (requiredModule) {
      const request = context.switchToHttp().getRequest<AuthenticatedSchoolRequest>();
      const schoolId = request.schoolUser?.schoolId;
      const module = schoolId
        ? await this.prisma.schoolModule.findUnique({
            where: { schoolId_moduleCode: { schoolId, moduleCode: requiredModule } },
            select: { enabled: true, module: { select: { isAvailable: true } } },
          })
        : null;
      if (!module?.enabled || !module.module.isAvailable) {
        throw new ForbiddenException({ code: 'MODULE_NOT_ENABLED', message: 'This school module is not enabled.' });
      }
    }

    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedSchoolRequest>();
    const granted = new Set(request.schoolUser?.permissions ?? []);
    if (required.every((permission) => granted.has(permission))) return true;
    throw new ForbiddenException({ code: 'PERMISSION_DENIED', message: 'The school role does not grant this permission.' });
  }
}

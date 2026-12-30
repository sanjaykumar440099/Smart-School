import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { domainToASCII } from 'node:url';
import type { Request } from 'express';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import type { AccessTokenClaims } from './platform-user.interface.js';
import { requestTenantHost } from '../security/tenant-host.js';

export type AuthenticatedSchoolRequest = Request & {
  schoolUser: {
    id: string;
    email: string;
    teacherStaffId?: string | null;
    schoolId: string;
    role: string;
    permissions: string[];
    issuedAt?: number;
  };
};

@Injectable()
export class SchoolAccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PlatformPrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedSchoolRequest>();
    const [scheme, token] = request.headers.authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw this.unauthorized();

    let payload: AccessTokenClaims;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenClaims>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        issuer: 'smart-school',
        audience: 'smart-school-api',
      });
    } catch {
      throw this.unauthorized();
    }
    if (payload.use !== 'access' || !payload.schoolId || !payload.role || payload.role === 'SUPER_ADMIN') {
      throw this.unauthorized();
    }

    const hostname = this.normalizeHostname(requestTenantHost(request));
    const domain = await this.prisma.schoolDomain.findFirst({
      where: {
        hostname,
        schoolId: payload.schoolId,
        verifiedAt: { not: null },
        school: { status: 'ACTIVE' },
      },
      select: { id: true },
    });
    if (!domain) throw this.unauthorized();

    const membership = await this.prisma.schoolMembership.findFirst({
      where: {
        platformUserId: payload.sub,
        schoolId: payload.schoolId,
        status: 'ACTIVE',
        platformUser: { isActive: true },
        school: { status: 'ACTIVE' },
      },
      select: {
        teacherStaffId: true,
        platformUser: { select: { id: true, email: true } },
        role: {
          select: {
            code: true,
            permissions: { select: { permission: { select: { code: true } } } },
          },
        },
      },
    });
    if (!membership || membership.role.code !== payload.role) throw this.unauthorized();

    request.schoolUser = {
      id: membership.platformUser.id,
      email: membership.platformUser.email,
      teacherStaffId: membership.teacherStaffId,
      schoolId: payload.schoolId,
      role: membership.role.code,
      issuedAt: payload.iat,
      permissions: membership.role.permissions.map(({ permission }) => permission.code),
    };
    return true;
  }

  private normalizeHostname(input: string): string {
    const candidate = input.trim().replace(/\.$/, '').toLowerCase();
    const hostname = domainToASCII(candidate);
    const label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
    if (
      /[/\\?#@:\s]/.test(candidate) ||
      !hostname ||
      hostname.length > 253 ||
      !new RegExp(`^(?:${label})(?:\\.(?:${label}))*$`).test(hostname)
    ) {
      throw this.unauthorized();
    }
    return hostname;
  }

  private unauthorized(): UnauthorizedException {
    return new UnauthorizedException({ code: 'INVALID_SCHOOL_SESSION', message: 'An active school session is required.' });
  }
}

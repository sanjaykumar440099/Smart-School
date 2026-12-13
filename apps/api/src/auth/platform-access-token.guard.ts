import { isUUID } from 'class-validator';
import {
  CanActivate,
  ForbiddenException,
  SetMetadata,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import type { AccessTokenClaims } from './platform-user.interface.js';

export const PlatformRoles = (...roles: string[]) => SetMetadata('platformRoles', roles);

export type AuthenticatedPlatformRequest = Request & {
  platformUser: { id: string; email: string; platformRole: 'SUPER_ADMIN' | 'PLATFORM_SUPPORT' | 'PLATFORM_BILLING' };
};

@Injectable()
export class PlatformAccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PlatformPrismaService,
    private readonly reflector: Reflector = new Reflector(),
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedPlatformRequest>();
    const authorization = request.headers.authorization;
    const [scheme, token] = authorization?.split(' ') ?? [];
    if (scheme !== 'Bearer' || !token) throw new UnauthorizedException();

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

    if (!isUUID(payload.sub) || payload.use !== 'access' || !['SUPER_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_BILLING'].includes(payload.role) || payload.schoolId) throw this.unauthorized();
    const user = await this.prisma.platformUser.findFirst({
      where: { id: payload.sub, platformRole: { not: null }, isActive: true },
      select: { id: true, email: true, platformRole: true },
    });
    if (!user || user.platformRole !== payload.role) throw this.unauthorized();
    const allowed = this.reflector.getAllAndOverride<string[]>('platformRoles', [context.getHandler(), context.getClass()]) ?? [];
    if (user.platformRole !== 'SUPER_ADMIN' && !allowed.includes(user.platformRole!)) throw new ForbiddenException('Your platform role cannot perform this action.');
    request.platformUser = { ...user, platformRole: user.platformRole! };
    return true;
  }

  private unauthorized(): UnauthorizedException {
    return new UnauthorizedException({ code: 'INVALID_ACCESS_TOKEN', message: 'Authentication required' });
  }
}

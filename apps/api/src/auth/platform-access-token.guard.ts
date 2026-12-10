import { isUUID } from 'class-validator';
import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import type { AccessTokenClaims } from './platform-user.interface.js';

export type AuthenticatedPlatformRequest = Request & {
  platformUser: { id: string; email: string; platformRole: 'SUPER_ADMIN' };
};

@Injectable()
export class PlatformAccessTokenGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PlatformPrismaService,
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

    if (!isUUID(payload.sub) || payload.use !== 'access' || payload.role !== 'SUPER_ADMIN' || payload.schoolId) throw this.unauthorized();
    const user = await this.prisma.platformUser.findFirst({
      where: { id: payload.sub, platformRole: 'SUPER_ADMIN', isActive: true },
      select: { id: true, email: true, platformRole: true },
    });
    if (!user || user.platformRole !== 'SUPER_ADMIN') throw this.unauthorized();
    request.platformUser = { ...user, platformRole: 'SUPER_ADMIN' };
    return true;
  }

  private unauthorized(): UnauthorizedException {
    return new UnauthorizedException({ code: 'INVALID_ACCESS_TOKEN', message: 'Authentication required' });
  }
}

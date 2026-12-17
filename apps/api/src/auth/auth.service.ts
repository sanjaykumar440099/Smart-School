import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { BadRequestException, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { domainToASCII } from 'node:url';
import * as argon2 from 'argon2';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import type { LoginDto, SchoolLoginDto } from './dto/login.dto.js';
import type { AccessTokenClaims } from './platform-user.interface.js';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_DAYS = 30;

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  tokenType: 'Bearer';
  expiresIn: number;
}

@Injectable()
export class AuthService {
  private dummyHashPromise?: Promise<string>;

  constructor(
    private readonly prisma: PlatformPrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  async platformLogin(input: LoginDto, requestMeta: { ip?: string; requestId?: string }): Promise<TokenPair> {
    const email = input.email.trim().toLowerCase();
    const user = await this.prisma.platformUser.findUnique({ where: { email } });
    const validPassword = user
      ? await argon2.verify(user.passwordHash, input.password).catch(() => false)
      : await this.verifyDummyHash(input.password);

    if (!user || !user.isActive || !user.platformRole || !validPassword) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect' });
    }

    const pair = await this.createTokenPair(user.id, randomUUID(), user.platformRole);
    await this.prisma.$transaction([
      this.prisma.platformUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
      this.prisma.platformAuditLog.create({
        data: {
          actorUserId: user.id,
          action: 'auth.platform.login',
          entityType: 'PlatformUser',
          entityId: user.id,
          ipAddress: requestMeta.ip,
          requestId: requestMeta.requestId,
        },
      }),
    ]);
    return pair;
  }

  async schoolLogin(
    input: SchoolLoginDto,
    hostnameInput: string,
    requestMeta: { ip?: string; requestId?: string },
  ): Promise<TokenPair> {
    const hostname = this.normalizeHostname(hostnameInput);
    const domain = await this.prisma.schoolDomain.findFirst({
      where: { hostname, verifiedAt: { not: null }, school: { status: 'ACTIVE' } },
      select: { schoolId: true },
    });
    const email = input.email.trim().toLowerCase();
    const user = await this.prisma.platformUser.findUnique({ where: { email } });
    const validPassword = user
      ? await argon2.verify(user.passwordHash, input.password).catch(() => false)
      : await this.verifyDummyHash(input.password);
    const membership = user && domain
      ? await this.prisma.schoolMembership.findFirst({
          where: {
            platformUserId: user.id,
            schoolId: domain.schoolId,
            status: 'ACTIVE',
            school: { status: 'ACTIVE' },
          },
          select: { role: { select: { code: true } } },
        })
      : null;

    if (!user || !user.isActive || !domain || !membership || !validPassword) {
      throw new UnauthorizedException({ code: 'INVALID_CREDENTIALS', message: 'Email or password is incorrect' });
    }

    if (user.mustChangePassword) {
      if (!input.newPassword) {
        throw new ForbiddenException({ code: 'PASSWORD_CHANGE_REQUIRED', message: 'Choose a personal password before signing in.' });
      }
      if (input.newPassword === input.password) {
        throw new BadRequestException({ code: 'PASSWORD_REUSED', message: 'Choose a different password.' });
      }
      const passwordHash = await argon2.hash(input.newPassword, { type: argon2.argon2id });
      await this.prisma.$transaction(async (tx) => {
        const changed = await tx.platformUser.updateMany({
          where: { id: user.id, isActive: true, mustChangePassword: true, passwordHash: user.passwordHash },
          data: { passwordHash, mustChangePassword: false },
        });
        if (changed.count !== 1) throw new UnauthorizedException('Sign in again.');
        await tx.refreshToken.updateMany({ where: { platformUserId: user.id, revokedAt: null }, data: { revokedAt: new Date() } });
        await tx.platformAuditLog.create({ data: {
          actorUserId: user.id, schoolId: domain.schoolId, action: 'auth.school.initial_password_changed',
          entityType: 'PlatformUser', entityId: user.id, requestId: requestMeta.requestId,
        } });
      });
    } else if (input.newPassword !== undefined) {
      throw new BadRequestException('Initial password setup is already complete.');
    }

    const pair = await this.createTokenPair(user.id, randomUUID(), membership.role.code, domain.schoolId);
    await this.prisma.$transaction([
      this.prisma.platformUser.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } }),
      this.prisma.platformAuditLog.create({
        data: {
          actorUserId: user.id,
          schoolId: domain.schoolId,
          action: 'auth.school.login',
          entityType: 'SchoolMembership',
          entityId: user.id,
          ipAddress: requestMeta.ip,
          requestId: requestMeta.requestId,
        },
      }),
    ]);
    return pair;
  }

  async refresh(rawRefreshToken: string, hostnameInput?: string): Promise<TokenPair> {
    const tokenHash = this.hashToken(rawRefreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { platformUser: true },
    });
    if (!stored) throw this.invalidRefresh();

    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw this.invalidRefresh();
    }

    if (stored.expiresAt <= new Date() || !stored.platformUser.isActive || stored.platformUser.mustChangePassword) {
      await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
      throw this.invalidRefresh();
    }

    let role: string;
    if (stored.schoolId) {
      if (!hostnameInput) throw this.invalidRefresh();
      const hostname = this.normalizeHostname(hostnameInput);
      const [domain, membership] = await Promise.all([
        this.prisma.schoolDomain.findFirst({
          where: {
            schoolId: stored.schoolId,
            hostname,
            verifiedAt: { not: null },
            school: { status: 'ACTIVE' },
          },
          select: { id: true },
        }),
        this.prisma.schoolMembership.findFirst({
          where: {
            platformUserId: stored.platformUserId,
            schoolId: stored.schoolId,
            status: 'ACTIVE',
            school: { status: 'ACTIVE' },
          },
          select: { role: { select: { code: true } } },
        }),
      ]);
      if (!domain || !membership) {
        await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
        throw this.invalidRefresh();
      }
      role = membership.role.code;
    } else {
      if (!stored.platformUser.platformRole) {
        await this.prisma.refreshToken.update({ where: { id: stored.id }, data: { revokedAt: new Date() } });
        throw this.invalidRefresh();
      }
      role = stored.platformUser.platformRole;
    }

    const nextRawToken = randomBytes(48).toString('base64url');
    const nextId = randomUUID();
    const now = new Date();
    const rotated = await this.prisma.$transaction(async (tx) => {
      const revoked = await tx.refreshToken.updateMany({
        where: { id: stored.id, revokedAt: null, expiresAt: { gt: now } },
        data: { revokedAt: now, replacedById: nextId },
      });
      if (revoked.count !== 1) return false;
      await tx.refreshToken.create({
        data: {
          id: nextId,
          platformUserId: stored.platformUserId,
          schoolId: stored.schoolId,
          familyId: stored.familyId,
          tokenHash: this.hashToken(nextRawToken),
          expiresAt: this.refreshExpiry(),
        },
      });
      return true;
    });
    if (!rotated) {
      await this.prisma.refreshToken.updateMany({
        where: { familyId: stored.familyId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw this.invalidRefresh();
    }

    return this.tokenPair(stored.platformUserId, role, nextRawToken, stored.schoolId ?? undefined);
  }

  async changeSchoolPassword(id:string,schoolId:string,current:string,next:string){
    const user=await this.prisma.platformUser.findFirst({where:{id,isActive:true,mustChangePassword:false,platformRole:null},select:{passwordHash:true}});
    if(!user||current===next||!await argon2.verify(user.passwordHash,current).catch(()=>false))
      throw new BadRequestException({code:'PASSWORD_CHANGE_INVALID',message:'Check current and new passwords.'});
    const passwordHash=await argon2.hash(next,{type:argon2.argon2id});
    await this.prisma.$transaction(async tx=>{
      const result=await tx.platformUser.updateMany({where:{id,isActive:true,passwordHash:user.passwordHash},data:{passwordHash}});
      if(!result.count)throw new UnauthorizedException();
      await tx.refreshToken.updateMany({where:{platformUserId:id,revokedAt:null},data:{revokedAt:new Date()}});
      await tx.platformAuditLog.create({data:{actorUserId:id,schoolId,action:'auth.school.password_changed',entityType:'PlatformUser',entityId:id}});
    });
    return {success:true};
  }

  async logout(rawRefreshToken: string): Promise<{ success: true }> {
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash: this.hashToken(rawRefreshToken), revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return { success: true };
  }

  private async createTokenPair(userId: string, familyId: string, role: string, schoolId?: string): Promise<TokenPair> {
    const refreshToken = randomBytes(48).toString('base64url');
    await this.prisma.refreshToken.create({
      data: {
        platformUserId: userId,
        schoolId,
        familyId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: this.refreshExpiry(),
      },
    });
    return this.tokenPair(userId, role, refreshToken, schoolId);
  }

  private tokenPair(userId: string, role: string, refreshToken: string, schoolId?: string): Promise<TokenPair> {
    const payload: AccessTokenClaims = schoolId
      ? { sub: userId, role, schoolId, use: 'access' }
      : { sub: userId, role, use: 'access' };
    return this.jwt
      .signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        issuer: 'smart-school',
        audience: 'smart-school-api',
        expiresIn: ACCESS_TOKEN_TTL_SECONDS,
      })
      .then((accessToken) => ({ accessToken, refreshToken, tokenType: 'Bearer', expiresIn: ACCESS_TOKEN_TTL_SECONDS }));
  }

  private refreshExpiry(): Date {
    return new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private invalidRefresh(): UnauthorizedException {
    return new UnauthorizedException({ code: 'INVALID_REFRESH_TOKEN', message: 'Refresh token is invalid or expired' });
  }

  private async verifyDummyHash(password: string): Promise<boolean> {
    const configuredHash = this.config.get<string>('DUMMY_ARGON2_HASH')?.trim();
    const hash = configuredHash || await (this.dummyHashPromise ??= argon2.hash(randomBytes(32), {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 1,
      hashLength: 32,
    }));
    return argon2.verify(hash, password).catch(() => false);
  }

  private normalizeHostname(input: string): string {
    const candidate = input.trim().replace(/\.$/, '').toLowerCase();
    const hostname = domainToASCII(candidate);
    const label = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
    if (/[\/\\?#@:\s]/.test(candidate) || !hostname || hostname.length > 253 || !new RegExp(`^(?:${label})(?:\\.(?:${label}))*$`).test(hostname)) {
      throw new UnauthorizedException({ code: 'INVALID_TENANT_DOMAIN', message: 'Tenant domain is not authorized.' });
    }
    return hostname;
  }
}

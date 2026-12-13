import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException, UnauthorizedException, type ExecutionContext } from '@nestjs/common';
import { PlatformAccessTokenGuard } from './platform-access-token.guard.js';
import type { JwtService } from '@nestjs/jwt';
import type { ConfigService } from '@nestjs/config';
import type { Reflector } from '@nestjs/core';
import type { PlatformPrismaService } from '../database/platform-prisma.service.js';
const id = '11111111-1111-4111-8111-111111111111';
function setup(role: string, allowed: string[] = [], storedRole = role) {
 const request = { headers: { authorization: 'Bearer token' } };
 const guard = new PlatformAccessTokenGuard({ verifyAsync: vi.fn(async () => ({ sub: id, role, use: 'access' })) } as unknown as JwtService,
 { getOrThrow: () => 'secret' } as unknown as ConfigService,
 { platformUser: { findFirst: vi.fn(async () => ({ id, email: 'operator@example.test', platformRole: storedRole })) } } as unknown as PlatformPrismaService,
 { getAllAndOverride: () => allowed } as unknown as Reflector);
 const context = { switchToHttp: () => ({ getRequest: () => request }), getHandler: () => () => {}, getClass: () => class {} } as unknown as ExecutionContext;
 return { guard, context };
}
describe('platform role enforcement', () => {
 it('denies support access to unannotated administration endpoints', async () => { const {guard, context}=setup('PLATFORM_SUPPORT'); await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException); });
 it('allows support only on explicitly granted operations', async () => { const {guard, context}=setup('PLATFORM_SUPPORT',['PLATFORM_SUPPORT']); await expect(guard.canActivate(context)).resolves.toBe(true); });
 it('does not give billing access to support actions', async () => { const {guard, context}=setup('PLATFORM_BILLING',['PLATFORM_SUPPORT']); await expect(guard.canActivate(context)).rejects.toBeInstanceOf(ForbiddenException); });
 it('allows Super Admin on administration endpoints', async () => { const {guard, context}=setup('SUPER_ADMIN'); await expect(guard.canActivate(context)).resolves.toBe(true); });
 it('rejects tokens issued for a previous role', async () => { const {guard, context}=setup('SUPER_ADMIN',[],'PLATFORM_SUPPORT'); await expect(guard.canActivate(context)).rejects.toBeInstanceOf(UnauthorizedException); });
});

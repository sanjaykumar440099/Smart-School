import { ConflictException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { PlatformConsoleService } from './platform-console.service.js';
import type { PlatformPrismaService } from '../database/platform-prisma.service.js';
import type { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { SchoolRegistrationService } from './school-registration.service.js';

function fixture(status = 'PENDING_PAYMENT', count = 1) {
  const tx = {
    $queryRaw: vi.fn(),
    schoolSubscription: {
      findUnique: vi.fn(async () => ({ id: 'sub', status, school: { status: 'ACTIVE' }, plan: { isActive: true } })),
      updateMany: vi.fn(async () => ({ count })),
    },
    platformAuditLog: { create: vi.fn() },
  };
  const db = { $transaction: vi.fn(async (callback: (client: typeof tx) => unknown) => callback(tx)) };
  const service = new PlatformConsoleService(db as unknown as PlatformPrismaService, {} as TenantDatabaseClientManager, {} as SchoolRegistrationService);
  return { service, tx, db };
}

const input = { status: 'TRIAL' as const, version: '2026-12-10T00:00:00.000Z', endDate: '2099-01-31' };
describe('Super Admin actions', () => {
  it('starts a quoted trial with an exclusive UTC boundary and an attributed audit event', async () => {
    const { service, tx } = fixture();
    const result = await service.setTerm('school', 'admin', input);
    expect(result.endsAt.toISOString()).toBe('2099-02-01T00:00:00.000Z');
    expect(tx.schoolSubscription.updateMany.mock.calls).toHaveLength(1);
    expect(tx.platformAuditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ schoolId: 'school', actorUserId: 'admin', action: 'billing.term.TRIAL' }) });
  });
  it('rejects an outdated quote without auditing a successful activation', async () => {
    const { service, tx } = fixture('PENDING_PAYMENT', 0);
    await expect(service.setTerm('school', 'admin', input)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.platformAuditLog.create).not.toHaveBeenCalled();
  });
  it('prevents resetting an active agreement to a trial', async () => {
    const { service, tx } = fixture('ACTIVE');
    await expect(service.setTerm('school', 'admin', input)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.schoolSubscription.updateMany).not.toHaveBeenCalled();
  });
  it('preserves the signed-in operator account', async () => {
    const { service, db } = fixture();
    await expect(service.operatorAccess('admin', 'admin', false)).rejects.toBeInstanceOf(ForbiddenException);
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});

describe('provider reconciliation', () => {
  const input = { statementDate: '2025-01-01', statementRef: 'statement-1', schoolAmount: '225.50', platformFee: '20.25' };
  function financeFixture(stage: string, count: number) {
    const tx = {
      schoolMerchantOnboarding: { findUnique: vi.fn(async () => ({ stage, provider: 'CASHFREE', merchantRef: 'school-merchant' })) },
      providerSettlement: { createMany: vi.fn(async () => ({ count })), updateMany: vi.fn(async () => ({ count })),
        findUniqueOrThrow: vi.fn(async () => ({ schoolId: 'school' })) },
      platformAuditLog: { create: vi.fn() },
    };
    const db = { $transaction: (callback: (transaction: typeof tx) => unknown) => callback(tx) };
    return { service: new PlatformConsoleService(db as unknown as PlatformPrismaService, {} as TenantDatabaseClientManager, {} as SchoolRegistrationService), tx };
  }
  it('requires verified merchant onboarding before recording amounts', async () => {
    const { service, tx } = financeFixture('DRAFT', 1);
    await expect(service.recordStatement('school', 'actor', input)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.providerSettlement.createMany).not.toHaveBeenCalled();
  });
  it('preserves the original entry when the provider statement is repeated', async () => {
    const { service, tx } = financeFixture('VERIFIED', 0);
    await expect(service.recordStatement('school', 'actor', input)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.platformAuditLog.create).not.toHaveBeenCalled();
  });
  it('limits transfer confirmation to pending statements dated on or before the transfer', async () => {
    const { service, tx } = financeFixture('VERIFIED', 1);
    await service.confirmTransfer('statement', 'actor', { transferRef: 'transfer-1', settledAt: '2025-01-03' });
    expect(tx.providerSettlement.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'statement', settledAt: null, statementDate: { lte: new Date('2025-01-03') } },
    }));
    expect(tx.platformAuditLog.create).toHaveBeenCalledOnce();
  });
});


describe('school information editing', () => {
  function setup(count = 1) {
    const tx = {
      school: {
        findUnique: vi.fn(async () => ({ onboardingProfile: { retained: 'value', state: 'Old' } })),
        updateMany: vi.fn(async () => ({ count })),
      },
      platformAuditLog: { create: vi.fn() },
    };
    const db = { $transaction: (run: (client: typeof tx) => unknown) => run(tx) };
    return { tx, service: new PlatformConsoleService(db as unknown as PlatformPrismaService, {} as TenantDatabaseClientManager, {} as SchoolRegistrationService) };
  }
  const dto = { name: 'Updated school', version: '2026-12-13T00:00:00Z', schoolType: 'PRIMARY', address: 'Main road', state: 'New', district: '', pinCode: '', academicSession: '', adminMobile: '' };
  it('preserves other profile fields and attributes the change to the operator', async () => {
    const { service, tx } = setup();
    await service.updateInformation('school', 'operator', dto);
    expect(tx.school.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'school', updatedAt: new Date(dto.version) },
      data: expect.objectContaining({ name: dto.name, onboardingProfile: expect.objectContaining({ retained: 'value', state: 'New' }) }),
    }));
    expect(tx.platformAuditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ actorUserId: 'operator', action: 'school.information.update', schoolId: 'school' }) });
  });
  it('rejects stale edits without writing a success audit event', async () => {
    const { service, tx } = setup(0);
    await expect(service.updateInformation('school', 'operator', dto)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.platformAuditLog.create).not.toHaveBeenCalled();
  });
});


describe('subscription plan catalog', () => {
  const input = { code: 'BASIC', name: 'Basic', monthlyPrice: '100.00', halfYearlyPrice: '550.00', annualPrice: '1000.00', trialDays: 14, minimumStudentCount: 0, studentLimit: 100, isActive: true, version: '2026-12-13T00:00:00Z' };
  function setup(count = 1) {
    const tx = { subscriptionPlan: { create: vi.fn(async () => ({ id: 'plan' })), updateMany: vi.fn(async () => ({ count })) }, platformAuditLog: { create: vi.fn() } };
    const db = { $transaction: vi.fn(async (run: (client: typeof tx) => unknown) => run(tx)) };
    return { service: new PlatformConsoleService(db as unknown as PlatformPrismaService, {} as TenantDatabaseClientManager, {} as SchoolRegistrationService), tx, db };
  }
  it('creates a catalog plan and attributes its audit record', async () => {
    const { service, tx } = setup();
    await expect(service.saveCatalogPlan(null, 'operator', input)).resolves.toEqual({ id: 'plan' });
    expect(tx.subscriptionPlan.create).toHaveBeenCalledWith({ data: expect.objectContaining({ monthlyPrice: '100.00', annualPrice: '1000.00' }) });
    expect(tx.platformAuditLog.create).toHaveBeenCalledWith({ data: expect.objectContaining({ action: 'billing.plan.create', actorUserId: 'operator' }) });
  });
  it('rejects stale edits', async () => {
    const { service, tx } = setup(0);
    await expect(service.saveCatalogPlan('plan', 'operator', input)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.platformAuditLog.create).not.toHaveBeenCalled();
  });
  it('rejects invalid student limits before writing', async () => {
    const { service, db } = setup();
    await expect(service.saveCatalogPlan(null, 'operator', { ...input, minimumStudentCount: 101 })).rejects.toThrow('Minimum students');
    expect(db.$transaction).not.toHaveBeenCalled();
  });
});


describe('school administrator and operator updates', () => {
  function setup(count = 1) {
    const tx = { schoolMembership: { findFirst: vi.fn(async () => ({id:'membership'})) }, platformUser: { updateMany: vi.fn(async () => ({count})) }, refreshToken: {updateMany:vi.fn()}, platformAuditLog:{create:vi.fn()} };
    const db = {$transaction:(run:(client:typeof tx)=>unknown)=>run(tx)};
    return {tx,service:new PlatformConsoleService(db as unknown as PlatformPrismaService,{} as TenantDatabaseClientManager,{} as SchoolRegistrationService)};
  }
  const dto={version:'2026-12-13T00:00:00Z',firstName:'School',lastName:'Admin',email:'updated@example.test'};
  it('scopes administrator editing to the selected school and rejects shared identities',async()=>{
    const {service,tx}=setup(0);
    await expect(service.updateAdministrator('school','user','actor',dto)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.platformUser.updateMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({id:'user',platformRole:null,memberships:{every:{schoolId:'school'}}})}));
    expect(tx.platformAuditLog.create).not.toHaveBeenCalled();
  });
  it('revokes refresh sessions after a successful identity change',async()=>{
    const {service,tx}=setup();
    await service.updateAdministrator('school','user','actor',dto);
    expect(tx.refreshToken.updateMany).toHaveBeenCalledWith(expect.objectContaining({where:{platformUserId:'user',revokedAt:null}}));
    expect(tx.platformAuditLog.create).toHaveBeenCalled();
  });
  it('prevents an operator changing their own role',async()=>{
    const {service}=setup();
    await expect(service.operatorRole('actor','actor','PLATFORM_SUPPORT')).rejects.toBeInstanceOf(ForbiddenException);
  });
});

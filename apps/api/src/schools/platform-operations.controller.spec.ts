import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { AuthenticatedPlatformRequest } from '../auth/platform-access-token.guard.js';
import type { PlatformPrismaService } from '../database/platform-prisma.service.js';
import type { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { DeviceFixController, PlatformOperationsController } from './platform-operations.controller.js';

const actor = { platformUser: { id: 'operator' } } as AuthenticatedPlatformRequest;
function fixture() {
  const tx = {
    $queryRaw: vi.fn(),
    platformAuditLog: { create: vi.fn() },
    schoolMembership: { findFirst: vi.fn() },
    parentSubscriptionTerm: { findUnique: vi.fn(), upsert: vi.fn() },
    busGpsDevice: { upsert: vi.fn(), findFirst: vi.fn(), updateMany: vi.fn() },
  };
  const db = {
    ...tx,
    $transaction: (op: (t: typeof tx) => unknown) => op(tx),
  } as unknown as PlatformPrismaService;
  const withSchoolClient = vi.fn();
  const ops = new PlatformOperationsController(db, {
    withSchoolClient,
  } as unknown as TenantDatabaseClientManager);
  return { tx, ops, withSchoolClient, fixes: new DeviceFixController(db) };
}
describe('Super Admin dashboard operations', () => {
  it('records an existing active parent membership at the selected school and audits the term', async () => {
    const { tx, ops } = fixture();
    tx.schoolMembership.findFirst.mockResolvedValue({ id: 'parent' });
    await ops.parentTerm('school', { email: 'Demo@Example.com', endDate: '2099-02-28' }, actor);
    expect(tx.schoolMembership.findFirst.mock.calls[0][0].where).toMatchObject({
      schoolId: 'school',
      status: 'ACTIVE',
      role: { code: 'PARENT' },
      platformUser: { email: 'demo@example.com', isActive: true },
    });
    expect(tx.parentSubscriptionTerm.upsert.mock.calls[0][0].create.endsAt.toISOString()).toBe(
      '2099-03-01T00:00:00.000Z',
    );
    expect(tx.platformAuditLog.create).toHaveBeenCalledOnce();
  });
  it('preserves longer existing parent terms', async () => {
    const { tx, ops } = fixture();
    tx.schoolMembership.findFirst.mockResolvedValue({ id: 'parent' });
    tx.parentSubscriptionTerm.findUnique.mockResolvedValue({ endsAt: new Date('2099-03-02') });
    await expect(
      ops.parentTerm('school', { email: 'demo@example.com', endDate: '2099-02-28' }, actor),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.parentSubscriptionTerm.upsert).not.toHaveBeenCalled();
  });
  it('pairs only a current bus at the chosen school and stores the key digest', async () => {
    const { tx, ops, withSchoolClient } = fixture();
    withSchoolClient.mockResolvedValueOnce(0).mockResolvedValueOnce(1);
    await expect(ops.pair('school', 'bus', actor)).rejects.toBeInstanceOf(NotFoundException);
    const pair = await ops.pair('school', 'bus', actor);
    const change = tx.busGpsDevice.upsert.mock.calls[0][0];
    expect(change.create.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(change)).not.toContain(pair.token);
    expect(change.where.schoolId_vehicleId).toEqual({ schoolId: 'school', vehicleId: 'bus' });
  });
  it('accepts recent authenticated fixes without moving the last fix backwards', async () => {
    const { fixes, tx } = fixture();
    tx.busGpsDevice.findFirst.mockResolvedValue({ id: 'paired' });
    const observedAt = new Date(Date.now() - 1000).toISOString();
    await fixes.fix('Bearer ' + 'k'.repeat(43), { observedAt });
    expect(tx.busGpsDevice.updateMany.mock.calls[0][0].where).toMatchObject({
      id: 'paired',
      OR: [{ lastFixAt: null }, { lastFixAt: { lt: new Date(observedAt) } }],
    });
    await expect(fixes.fix(undefined, { observedAt })).rejects.toBeInstanceOf(UnauthorizedException);
    await expect(
      fixes.fix('Bearer ' + 'k'.repeat(43), { observedAt: '2000-01-01T00:00:00Z' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

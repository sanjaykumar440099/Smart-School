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


describe('support ticket management', () => {
  function setup(count = 1) {
    const tx = {
      platformSupportTicket: {
        findUnique: vi.fn(async () => ({ id: 'ticket', replies: [{ body: 'Existing reply' }], closedAt: null })),
        updateMany: vi.fn(async () => ({ count })),
      },
      platformUser: { count: vi.fn(async () => 1) },
      platformAuditLog: { create: vi.fn() },
    };
    const db = { $transaction: (run: (client: typeof tx) => unknown) => run(tx) };
    return { tx, ops: new PlatformOperationsController(db as unknown as PlatformPrismaService, {} as TenantDatabaseClientManager) };
  }
  const update = { version: '2026-12-13T00:00:00Z', priority: 'HIGH', status: 'OPEN', reply: ' New reply ' };
  it('appends replies while preserving history and auditing the operator', async () => {
    const { ops, tx } = setup();
    await ops.updateTicket('ticket', update, actor);
    expect(tx.platformSupportTicket.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ priority: 'HIGH', closedAt: null, replies: [ { body: 'Existing reply' }, expect.objectContaining({ body: 'New reply', actorId: 'operator' }) ] }) }));
    expect(tx.platformAuditLog.create).toHaveBeenCalled();
  });
  it('rejects an outdated reply without recording success', async () => {
    const { ops, tx } = setup(0);
    await expect(ops.updateTicket('ticket', update, actor)).rejects.toBeInstanceOf(ConflictException);
    expect(tx.platformAuditLog.create).not.toHaveBeenCalled();
  });
});

describe('notification delivery', () => {
  it('writes deduplicated school inbox messages and records recipient count', async () => {
    const delivery = { id: 'delivery', schoolId: 'school', title: 'Notice', body: 'Message', createdBy: 'operator' };
    const createMany = vi.fn(async () => ({ count: 1 }));
    const update = vi.fn(async ({data}) => ({ ...delivery, ...data }));
    const db = {
      schoolMembership: { findMany: vi.fn(async () => [{ platformUserId: 'school-admin' }]) },
      platformNotificationDelivery: { create: vi.fn(async () => delivery), findUniqueOrThrow: vi.fn(async () => delivery), update },
      platformAuditLog: { create: vi.fn() },
      $transaction: vi.fn(),
    };
    db.$transaction.mockImplementation(async run => run(db));
    const ops = new PlatformOperationsController(db as unknown as PlatformPrismaService, { withSchoolClient: vi.fn(async (_school, run) => run({ schoolNotification: { createMany } })) } as unknown as TenantDatabaseClientManager);
    await expect(ops.notify({schoolId: 'school', title: 'Notice', body: 'Message'}, actor)).resolves.toMatchObject({ status: 'DELIVERED', recipientCount: 1 });
    expect(createMany).toHaveBeenCalledWith({ data: [expect.objectContaining({ userId: 'school-admin', dedupeKey: 'platform:delivery' })], skipDuplicates: true });
  });
});

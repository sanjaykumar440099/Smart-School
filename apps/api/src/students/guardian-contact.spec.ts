import { describe, expect, it, vi } from 'vitest';
import { StudentsService } from './students.service.js';
import type { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { PlatformPrismaService } from '../database/platform-prisma.service.js';

const input = { guardianFirstName: ' Mira ', guardianLastName: 'Singh', guardianPhone: '+91 98765-43210',
  guardianEmail: 'Mira@Example.org', expectedUpdatedAt: '2026-12-01T12:00:00.000Z' };
function setup(count: number, linked: boolean) {
  const guardian = { updateMany: vi.fn().mockResolvedValue({ count }), findFirst: vi.fn().mockResolvedValue(linked ? { id: 'g' } : null) };
  const tx = { guardian, schoolAuditLog: { create: vi.fn() } };
  const client = { $transaction: (f: (transaction: typeof tx) => unknown) => f(tx) };
  const tenants = { withSchoolClient: vi.fn((_id: string, f: (c: typeof client) => unknown) => f(client)) };
  const service = new StudentsService(tenants as unknown as TenantDatabaseClientManager, {} as PlatformPrismaService);
  return { tx, service, tenants };
}
describe('Guardian contact updates', () => {
  it('scopes writes to the tenant, student link and guardian version', async () => {
    const { tx, service, tenants } = setup(1, true);
    await service.updateGuardianContact('school', 'actor', 's', 'g', input);
    expect(tenants.withSchoolClient.mock.calls[0][0]).toBe('school');
    expect(tx.guardian.updateMany).toHaveBeenCalledWith({
      where: { id: 'g', students: { some: { studentId: 's' } }, updatedAt: new Date(input.expectedUpdatedAt) },
      data: { firstName: 'Mira', lastName: 'Singh', phone: '+919876543210', email: 'mira@example.org' },
    });
    expect(tx.schoolAuditLog.create).toHaveBeenCalledOnce();
  });
  it.each([[true, 409], [false, 404]] as const)('handles a missed update when linked=%s', async (linked, status) => {
    const { service, tx } = setup(0, linked);
    await expect(service.updateGuardianContact('school', 'actor', 's', 'g', input)).rejects.toMatchObject({ status });
    expect(tx.schoolAuditLog.create).not.toHaveBeenCalled();
  });
  it('reports a phone collision without merging guardian records', async () => {
    const { service, tx } = setup(0, true);
    tx.guardian.updateMany.mockRejectedValue({ code: 'P2002' });
    await expect(service.updateGuardianContact('school', 'actor', 's', 'g', input)).rejects.toMatchObject({
      response: { code: 'GUARDIAN_PHONE_TAKEN' },
    });
  });
});

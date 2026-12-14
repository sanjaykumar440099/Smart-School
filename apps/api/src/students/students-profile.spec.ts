import { describe, it, expect, vi } from 'vitest';
import type { PlatformPrismaService } from '../database/platform-prisma.service.js';
import type { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { StudentsService } from './students.service.js';

const input = {
  expectedUpdatedAt: '2026-12-01T12:00:00.000Z', firstName: '  Mira ', lastName: 'Singh',
  middleName: '', gender: 'FEMALE' as const, dateOfBirth: '2014-03-05',
};
function setup(count: number) {
  const student = {
    updateMany: vi.fn().mockResolvedValue({ count }),
    findUnique: vi.fn().mockResolvedValue({ id: 'student' }),
    findUniqueOrThrow: vi.fn().mockResolvedValue({ firstName: 'Mira' }),
  };
  const tx = { student, schoolAuditLog: { create: vi.fn() } };
  const client = { $transaction: (f: (db: typeof tx) => unknown) => f(tx) };
  const tenants = { withSchoolClient: (_id: string, f: (db: typeof client) => unknown) => f(client) };
  return { tx, service: new StudentsService(tenants as unknown as TenantDatabaseClientManager, {} as PlatformPrismaService) };
}

describe('Student profile updates', () => {
  it('saves normalized fields against the version the administrator opened and audits the change', async () => {
    const { service, tx } = setup(1);
    await expect(service.updateProfile('school', 'actor', 'student', input)).resolves.toEqual({ firstName: 'Mira' });
    expect(tx.student.updateMany).toHaveBeenCalledWith({
      where: { id: 'student', updatedAt: new Date(input.expectedUpdatedAt) },
      data: { firstName: 'Mira', lastName: 'Singh', middleName: null, dateOfBirth: new Date(input.dateOfBirth), gender: 'FEMALE' },
    });
    expect(tx.schoolAuditLog.create).toHaveBeenCalledOnce();
  });

  it('requires a reload when another administrator has updated the profile', async () => {
    const { service, tx } = setup(0);
    await expect(service.updateProfile('school', 'actor', 'student', input)).rejects.toMatchObject({ status: 409 });
    expect(tx.schoolAuditLog.create).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from 'vitest';
import { StudentDocumentsService, documentFormat } from './student-documents.service.js';
import type { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';

describe('Student documents', () => {
  it('detects the file signature independently of the client extension', () => {
    expect(documentFormat(Buffer.from('%PDF-1.7')).mimeType).toBe('application/pdf');
    expect(documentFormat(Buffer.from('89504e470d0a1a0a', 'hex')).suffix).toBe('png');
    expect(() => documentFormat(Buffer.from('not an image'))).toThrow();
  });

  it('binds downloads to both the tenant and selected student', async () => {
    const db = { studentDocument: { findFirst: vi.fn().mockResolvedValue(null) } };
    const tenants = { withSchoolClient: vi.fn((_id: string, f: (client: typeof db) => unknown) => f(db)) };
    const service = new StudentDocumentsService(tenants as unknown as TenantDatabaseClientManager);
    await expect(service.download('school', 'student', 'document')).rejects.toMatchObject({ status: 404 });
    expect(tenants.withSchoolClient.mock.calls[0][0]).toBe('school');
    expect(db.studentDocument.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'document', studentId: 'student' } }));
  });
});

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';

export const documentLimit = 3 * 1024 * 1024;
export interface DocumentUpload { originalname: string; buffer: Buffer }
const metadata = { id: true, filename: true, mimeType: true, size: true, uploadedAt: true } as const;

export function documentFormat(buffer: Buffer) {
  if (buffer.subarray(0, 5).toString('ascii') === '%PDF-') return { mimeType: 'application/pdf', suffix: 'pdf' };
  if (buffer.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) return { mimeType: 'image/png', suffix: 'png' };
  if (buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))) return { mimeType: 'image/jpeg', suffix: 'jpg' };
  throw new BadRequestException({ code: 'DOCUMENT_FORMAT', message: 'Choose a PDF, PNG or JPEG file.' });
}

@Injectable()
export class StudentDocumentsService {
  constructor(private readonly tenants: TenantDatabaseClientManager) {}

  list(schoolId: string, studentId: string) {
    return this.tenants.withSchoolClient(schoolId, async db => {
      const student = await db.student.findUnique({ where: { id: studentId }, select: {
        documents: { select: metadata, orderBy: [{ uploadedAt: 'desc' }, { id: 'asc' }] },
      } });
      if (!student) throw new NotFoundException();
      return student.documents;
    });
  }

  upload(schoolId: string, studentId: string, actorUserId: string, file?: DocumentUpload, name?: string) {
    if (!file?.buffer.length || file.buffer.length > documentLimit) throw new BadRequestException('Invalid file size.');
    const { mimeType, suffix } = documentFormat(file.buffer);
    const base = (typeof name === 'string' ? name : file.originalname).split(/[\\/]/).pop() ?? '';
    const stem = Array.from(base.replace(/\.[^.]*$/, '').replace(/[^\p{L}\p{M}\p{N} _()-]/gu, '').trim()).slice(0, 170).join('');
    const filename = (stem || 'document') + '.' + suffix;
    const digest = createHash('sha256').update(file.buffer).digest('hex');
    return this.tenants.withSchoolClient(schoolId, db => db.$transaction(async tx => {
      if (!await tx.student.findUnique({ where: { id: studentId }, select: { id: true } })) throw new NotFoundException();
      const inserted = await tx.studentDocument.createMany({ data: {
        studentId, filename, mimeType, digest, size: file.buffer.length, data: new Uint8Array(file.buffer),
      }, skipDuplicates: true });
      const document = await tx.studentDocument.findUniqueOrThrow({ where: { studentId_digest: { studentId, digest } }, select: metadata });
      if (inserted.count) await tx.schoolAuditLog.create({ data: {
        actorUserId, action: 'student.document.upload', entityType: 'StudentDocument', entityId: document.id, metadata: { studentId },
      } });
      return document;
    }));
  }

  download(schoolId: string, studentId: string, id: string) {
    return this.tenants.withSchoolClient(schoolId, async db => {
      const document = await db.studentDocument.findFirst({ where: { id, studentId }, select: { filename: true, mimeType: true, data: true } });
      if (!document) throw new NotFoundException();
      return document;
    });
  }
}

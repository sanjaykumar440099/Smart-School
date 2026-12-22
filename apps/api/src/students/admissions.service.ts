import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { AdmissionUpdateDto, WalkInDto } from './dto/admission.dto.js';

const fields = {
  id: true,
  name: true,
  phone: true,
  email: true,
  message: true,
  remarks: true,
  status: true,
  followUp: true,
  createdAt: true,
};
@Injectable()
export class AdmissionsService {
  constructor(
    private tenants: TenantDatabaseClientManager,
    private platform: PlatformPrismaService,
  ) {}
  async list(schoolId: string) {
    const online = await this.platform.websiteEnquiry.findMany({
      where: { schoolId, kind: 'admission' },
      select: fields,
    });
    const local = await this.tenants.withSchoolClient(schoolId, (c) =>
      c.admissionCase.findMany({
        include: { student: { select: { admissionNumber: true } } },
      }),
    );
    const ids = new Set(local.map((x) => x.id));
    return [
      ...local,
      ...online
        .filter((x) => !ids.has(x.id))
        .map((x) => ({ ...x, source: 'WEBSITE' })),
    ].sort((a, b) => +b.createdAt - +a.createdAt);
  }
  create(schoolId: string, actorUserId: string, b: WalkInDto) {
    return this.tenants.withSchoolClient(schoolId, (c) =>
      c.$transaction(async (tx) => {
        const { id } = await tx.admissionCase.create({
          data: {
            source: 'WALK_IN',
            name: b.name.trim(),
            phone: b.phone.trim(),
            email: b.email ?? '',
            message: b.message.trim(),
          },
        });
        await tx.schoolAuditLog.create({
          data: {
            actorUserId,
            action: 'admission.create',
            entityType: 'AdmissionCase',
            entityId: id,
            metadata: { source: 'WALK_IN' },
          },
        });
        return { id };
      }),
    );
  }
  async update(
    schoolId: string,
    actorUserId: string,
    id: string,
    b: AdmissionUpdateDto,
  ) {
    if (b.status === 'FOLLOW_UP' && !b.followUp)
      throw new BadRequestException('Follow-up date required');
    const data = {
      status: b.status,
      remarks: b.remarks.trim(),
      followUp:
        b.status === 'FOLLOW_UP' && b.followUp ? new Date(b.followUp) : null,
    };
    // Website leads remain in the CMS. A school takes ownership on its first decision.
    const lead = b.updatedAt
      ? null
      : await this.platform.websiteEnquiry.findFirst({
          where: { schoolId, id, kind: 'admission' },
          select: fields,
        });
    if (!b.updatedAt && !lead) throw new NotFoundException();
    return this.tenants.withSchoolClient(schoolId, (c) =>
      c.$transaction(async (tx) => {
        if (lead) {
          const inserted = await tx.admissionCase.createMany({
            data: [{ ...lead, ...data, source: 'WEBSITE' }],
            skipDuplicates: true,
          });
          if (!inserted.count) throw new ConflictException();
        } else if (b.updatedAt) {
          const result = await tx.admissionCase.updateMany({
            where: { id, studentId: null, updatedAt: new Date(b.updatedAt) },
            data,
          });
          if (!result.count) throw new ConflictException();
        }
        await tx.schoolAuditLog.create({
          data: {
            actorUserId,
            action: 'admission.update',
            entityType: 'AdmissionCase',
            entityId: id,
            metadata: { status: b.status },
          },
        });
        return { id };
      }),
    );
  }
}

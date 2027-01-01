import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { Prisma } from '@smart-school/database-clients/school';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';

export class CatalogEntry {
  @IsString() @Matches(/\S/) @MaxLength(80) name!: string;
  @IsOptional() @IsInt() @Min(0) @Max(1000) sortOrder?: number;
  @IsOptional() @IsInt() @Min(1) @Max(10000) capacity?: number | null;
  @IsBoolean() archived!: boolean;
}

type Tx = Prisma.TransactionClient;
export async function catalog(tx: Tx, yearId: string) {
  const year = await tx.academicYear.findUnique({ where: { id: yearId } });
  if (!year) throw new NotFoundException();
  const where = {
    OR: [{ yearSpecific: false }, { settings: { some: { yearId } } }],
  };
  const rows = await tx.schoolClass.findMany({
    where,
    include: {
      settings: { where: { yearId } },
      sections: {
        where,
        include: {
          settings: { where: { yearId } },
          homerooms: {
            where: { academicYearId: yearId },
            select: {
              room: true,
              staffMember: { select: { firstName: true, lastName: true } },
            },
          },
          _count: {
            select: {
              enrollments: {
                where: { academicYearId: yearId, status: 'ACTIVE' },
              },
            },
          },
        },
      },
    },
  });
  return rows
    .map((row) => {
      const config = row.settings.find((s) => s.yearId === yearId);
      return {
        id: row.id,
        yearSpecific: row.yearSpecific,
        name: config?.name ?? row.name,
        sortOrder: config?.sortOrder ?? row.sortOrder,
        archived: !!config?.archivedAt,
        sections: row.sections
          .map((section) => {
            const setting = section.settings.find((s) => s.yearId === yearId);
            const home = section.homerooms[0];
            return {
              id: section.id,
              yearSpecific: section.yearSpecific,
              name: setting?.name ?? section.name,
              archived: !!setting?.archivedAt,
              capacity: setting?.capacity ?? null,
              students: section._count.enrollments,
              teacher: home
                ? [home.staffMember.firstName, home.staffMember.lastName].join(
                    ' ',
                  )
                : '',
              room: home?.room ?? '',
            };
          })
          .sort((a, b) =>
            a.name.localeCompare(b.name, undefined, { numeric: true }),
          ),
      };
    })
    .sort(
      (a, b) =>
        a.sortOrder - b.sortOrder ||
        a.name.localeCompare(b.name, undefined, { numeric: true }),
    );
}

export async function assertOpenSection(
  tx: Tx,
  academicYearId: string,
  sectionId: string,
) {
  const year = await tx.academicYear.findUniqueOrThrow({
    where: { id: academicYearId },
  });
  const section = await tx.section.findUniqueOrThrow({
    where: { id: sectionId },
    include: {
      settings: { where: { yearId: academicYearId } },
      schoolClass: {
        include: { settings: { where: { yearId: academicYearId } } },
      },
    },
  });
  const setting = section.settings[0];
  if (
    (section.yearSpecific && !setting) ||
    (section.schoolClass.yearSpecific &&
      !section.schoolClass.settings.length) ||
    year.archivedAt ||
    year.closedAt ||
    setting?.archivedAt ||
    section.schoolClass.settings[0]?.archivedAt
  )
    throw new ConflictException('ARCHIVED');
  if (
    year.endDate.toISOString().slice(0, 10) <
    new Date().toISOString().slice(0, 10)
  )
    throw new ConflictException('YEAR_LOCKED');
  return setting;
}
export async function assertSeat(
  tx: Tx,
  academicYearId: string,
  sectionId: string,
) {
  const setting = await assertOpenSection(tx, academicYearId, sectionId);
  if (
    setting?.capacity &&
    (await tx.studentEnrollment.count({
      where: { academicYearId, sectionId, status: 'ACTIVE' },
    })) >= setting.capacity
  )
    throw new ConflictException('FULL_SECTION');
}

@Injectable()
export class AcademicCatalogService {
  constructor(private readonly db: TenantDatabaseClientManager) {}
  list(school: string, year: string) {
    return this.db.withSchoolClient(school, (client) =>
      client.$transaction((tx) => catalog(tx, year)),
    );
  }

  async lifecycle(
    school: string,
    actorUserId: string,
    id: string,
    action: string,
  ) {
    if (!['archive', 'restore', 'close'].includes(action))
      throw new BadRequestException();
    return this.db.withSchoolClient(school, (client) =>
      client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'student-cap:' + school}))`;
        const year = await tx.academicYear.findUnique({ where: { id } });
        if (!year) throw new NotFoundException();
        if (
          year.isCurrent ||
          (action === 'restore' ? !year.archivedAt : !!year.archivedAt) ||
          (action === 'close' && (year.closedAt || year.endDate > new Date()))
        )
          throw new ConflictException('catalog.YEAR_LOCKED');
        const data =
          action === 'close'
            ? { closedAt: new Date() }
            : { archivedAt: action === 'archive' ? new Date() : null };
        const updated = await tx.academicYear.update({ where: { id }, data });
        await tx.schoolAuditLog.create({
          data: {
            actorUserId,
            action: 'academic-year.' + action,
            entityType: 'AcademicYear',
            entityId: id,
            metadata: { name: year.name },
          },
        });
        return updated;
      }),
    );
  }

  async add(
    school: string,
    actorUserId: string,
    yearId: string,
    classId: string | null,
    input: CatalogEntry,
  ) {
    try {
      return await this.db.withSchoolClient(school, (client) =>
        client.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'student-cap:' + school}))`;
          const year = await tx.academicYear.findUnique({
            where: { id: yearId },
          });
          if (!year) throw new NotFoundException();
          if (
            year.closedAt ||
            year.archivedAt ||
            year.endDate.toISOString().slice(0, 10) <
              new Date().toISOString().slice(0, 10)
          )
            throw new ConflictException('YEAR_LOCKED');
          const all = await catalog(tx, yearId);
          const parent = all.find((x) => x.id === classId);
          if (classId && (!parent || parent.archived))
            throw new ConflictException('ARCHIVED');
          const name = input.name.trim();
          if (name.length > (classId ? 40 : 80))
            throw new BadRequestException();
          if (
            (parent?.sections ?? all).some(
              (x) => x.name.toLowerCase() === name.toLowerCase(),
            )
          )
            throw new ConflictException('DUPLICATE');
          const sortOrder = input.sortOrder ?? 0;
          const entity = classId
            ? await tx.section.create({
                data: {
                  yearSpecific: true,
                  schoolClassId: classId,
                  name,
                  settings: {
                    create: { yearId, name, capacity: input.capacity },
                  },
                },
              })
            : await tx.schoolClass.create({
                data: {
                  yearSpecific: true,
                  name,
                  sortOrder,
                  settings: { create: { yearId, name, sortOrder } },
                },
              });
          await tx.schoolAuditLog.create({
            data: {
              actorUserId,
              entityType: classId ? 'Section' : 'SchoolClass',
              entityId: entity.id,
              action: classId ? 'section.create' : 'class.create',
              metadata: { yearId, name },
            },
          });
          return { id: entity.id };
        }),
      );
    } catch (e) {
      if (e instanceof Error && 'code' in e && e.code === 'P2002')
        throw new ConflictException('DUPLICATE');
      throw e;
    }
  }

  async change(
    school: string,
    actorUserId: string,
    yearId: string,
    classId: string,
    sectionId: string | null,
    input?: CatalogEntry,
  ) {
    try {
      return await this.db.withSchoolClient(school, (client) =>
        client.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'student-cap:' + school}))`;
          const year = await tx.academicYear.findUnique({
            where: { id: yearId },
          });
          if (!year) throw new NotFoundException();
          if (
            year.closedAt ||
            year.archivedAt ||
            year.endDate.toISOString().slice(0, 10) <
              new Date().toISOString().slice(0, 10)
          )
            throw new ConflictException('YEAR_LOCKED');
          const all = await catalog(tx, yearId);
          const parent = all.find((c) => c.id === classId);
          const old = sectionId
            ? parent?.sections.find((s) => s.id === sectionId)
            : parent;
          if (!old || !parent) throw new NotFoundException();
          const masterId = old.id;
          const where = { yearId_masterId: { yearId, masterId } };
          const entityType = sectionId ? 'Section' : 'SchoolClass';
          if (!input) {
            // Legacy records appear in every year, including years without explicit settings.
            if (!old.yearSpecific) throw new ConflictException('IN_USE');
            if (
              !sectionId &&
              (await tx.section.count({ where: { schoolClassId: classId } }))
            )
              throw new ConflictException('IN_USE');
            // Foreign keys restrict removal if another year or operational record references this master.
            if (sectionId) {
              await tx.yearSection.deleteMany({ where: { yearId, masterId } });
              await tx.section.delete({ where: { id: masterId } });
            } else {
              await tx.yearClass.deleteMany({ where: { yearId, masterId } });
              await tx.schoolClass.delete({ where: { id: masterId } });
            }
          } else {
            const name = input.name.trim();
            if (!name || name.length > (sectionId ? 40 : 80))
              throw new BadRequestException();
            if (
              (sectionId ? parent.sections : all).some(
                (x) =>
                  x.id !== masterId &&
                  x.name.toLowerCase() === name.toLowerCase(),
              )
            )
              throw new ConflictException('DUPLICATE');
            const count =
              'students' in old
                ? old.students
                : parent.sections.reduce((n, s) => n + s.students, 0);
            if (input.archived && count) throw new ConflictException('IN_USE');
            const common = {
              name,
              archivedAt: input.archived ? new Date() : null,
            };
            if (sectionId) {
              if (parent.archived) throw new ConflictException('ARCHIVED');
              if (input.capacity != null && input.capacity < count)
                throw new ConflictException('FULL_SECTION');
              const data = { ...common, capacity: input.capacity ?? null };
              await tx.yearSection.upsert({
                where,
                create: { yearId, masterId, ...data },
                update: data,
              });
            } else {
              const data = {
                ...common,
                sortOrder: input.sortOrder ?? parent.sortOrder,
              };
              await tx.yearClass.upsert({
                where,
                create: { yearId, masterId, ...data },
                update: data,
              });
            }
          }
          await tx.schoolAuditLog.create({
            data: {
              actorUserId,
              entityType,
              entityId: masterId,
              action:
                entityType +
                '.' +
                (!input
                  ? 'delete'
                  : input.archived
                    ? 'archive'
                    : old.archived
                      ? 'restore'
                      : 'update'),
              metadata: {
                yearId,
                previousName: old.name,
                name: input?.name ?? null,
                wasArchived: old.archived,
                previousValue: 'students' in old ? old.capacity : old.sortOrder,
                value: input?.sortOrder ?? input?.capacity ?? null,
              },
            },
          });
          return { id: masterId };
        }),
      );
    } catch (e) {
      if (e instanceof Error && 'code' in e && e.code === 'P2003')
        throw new ConflictException('IN_USE');
      throw e;
    }
  }
}

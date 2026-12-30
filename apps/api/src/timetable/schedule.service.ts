import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import type { AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { TeacherPortalService } from '../teacher-portal/teacher-portal.service.js';
import type { Routine, Period, Plan, Entry, Cover, Exception } from './schedule.dto.js';
import {
  check,
  clock,
  conflict,
  dow,
  inside,
  iso,
  overlaps,
  periodsFor,
  validate,
  validatePeriods,
  type Tx,
} from './schedule.engine.js';
import { readSchedule } from './schedule.read.js';
type User = AuthenticatedSchoolRequest['schoolUser'];
@Injectable()
export class ScheduleService {
  constructor(
    private readonly manager: TenantDatabaseClientManager,
    private readonly portal: TeacherPortalService,
  ) {}
  async teacher(u: User, mode: string, date?: string) {
    const staff = await this.portal.teacherStaff(u.schoolId, u.teacherStaffId, u.role);
    return this.run(u, false, (tx) => readSchedule(tx, mode, staff.id, date), true);
  }
  async run<T>(u: User, write: boolean, fn: (tx: Tx) => Promise<T>, teacher = false) {
    if (!teacher && u.role !== 'SCHOOL_ADMIN') throw new ForbiddenException('School administrator required');
    try {
      return await this.manager.withSchoolClient(u.schoolId, (client) =>
        client.$transaction(
          async (tx) => {
            if (write) await tx.$executeRawUnsafe('SELECT pg_advisory_xact_lock(478206)');
            return fn(tx);
          },
          { timeout: 30000, isolationLevel: write ? 'ReadCommitted' : 'RepeatableRead' },
        ),
      );
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'P2025') throw new NotFoundException('Schedule resource not found');
      if (['P2002', 'P2003', 'P2034', 'P2004'].includes(code ?? ''))
        throw new ConflictException('Duplicate, invalid reference or concurrent schedule change');
      throw error;
    }
  }
  async editable(tx: Tx, id: string) {
    const r = await tx.schoolRoutine.findUniqueOrThrow({
      where: { id },
      include: { periods: true, _count: { select: { timetables: true } } },
    });
    if (r._count.timetables) conflict('Routine in use. Create a new routine for revisions.');
    return r;
  }
  async routine(tx: Tx, u: User, b: Routine, id?: string) {
    if (id) await this.editable(tx, id);
    const year = await tx.academicYear.findUniqueOrThrow({ where: { id: b.academicYearId } });
    const data = {
      academicYearId: b.academicYearId,
      name: b.name,
      startTime: b.startTime,
      endTime: b.endTime,
      workingDays: b.workingDays,
      timezone: b.timezone,
      isActive: b.isActive,
      effectiveFrom: new Date(b.effectiveFrom),
      effectiveTo: new Date(b.effectiveTo),
      updatedBy: u.id,
    };
    check(
      data.effectiveFrom >= year.startDate &&
        data.effectiveTo <= year.endDate &&
        data.effectiveFrom <= data.effectiveTo &&
        b.startTime < b.endTime,
      'Invalid year, dates or hours',
    );
    try {
      clock(b.timezone);
    } catch {
      check(false, 'Invalid IANA timezone');
    }
    if (await tx.schoolRoutine.count({ where: { timezone: { not: b.timezone } } }))
      conflict('Use one timezone across school shifts');
    const r = id
      ? await tx.schoolRoutine.update({ where: { id }, data })
      : await tx.schoolRoutine.create({ data: { ...data, createdBy: u.id } });
    validatePeriods(r, await tx.schoolPeriod.findMany({ where: { routineId: r.id } }));
    return r;
  }
  async period(tx: Tx, id: string, b?: Period, create = false) {
    const routineId = create ? id : (await tx.schoolPeriod.findUniqueOrThrow({ where: { id } })).routineId;
    const r = await this.editable(tx, routineId);
    if (!b) return tx.schoolPeriod.delete({ where: { id } });
    const data = { name: b.name, type: b.type, displayOrder: b.displayOrder, startTime: b.startTime, endTime: b.endTime, dayOfWeek: b.dayOfWeek ?? null, routineId };
    const p = create
      ? await tx.schoolPeriod.create({ data })
      : await tx.schoolPeriod.update({ where: { id }, data });
    validatePeriods(r, await tx.schoolPeriod.findMany({ where: { routineId } }));
    return p;
  }
  async draft(tx: Tx, id: string) {
    const t = await tx.schoolTimetable.findUniqueOrThrow({ where: { id } });
    if (t.status !== 'DRAFT') conflict('Only draft timetables may be edited');
    return t;
  }
  async plan(tx: Tx, u: User, b: Plan, id?: string) {
    const r = await tx.schoolRoutine.findUniqueOrThrow({ where: { id: b.routineId } });
    const data = {
      name: b.name,
      routineId: b.routineId,
      sectionId: b.sectionId,
      effectiveFrom: new Date(b.effectiveFrom),
      effectiveTo: new Date(b.effectiveTo),
      updatedBy: u.id,
    };
    check(
      r.isActive &&
        inside(data.effectiveFrom, r) &&
        inside(data.effectiveTo, r) &&
        data.effectiveFrom <= data.effectiveTo,
      'Invalid timetable range',
    );
    if (id) {
      const old = await this.draft(tx, id);
      check(old.sectionId === b.sectionId, 'Duplicate to change section');
      const t = await tx.schoolTimetable.update({ where: { id }, data });
      await validate(tx, id, false);
      return t;
    }
    const last = await tx.schoolTimetable.aggregate({
      where: { sectionId: b.sectionId },
      _max: { version: true },
    });
    return tx.schoolTimetable.create({
      data: { ...data, createdBy: u.id, version: (last._max.version ?? 0) + 1 },
    });
  }
  async copy(tx: Tx, u: User, id: string) {
    const t = await tx.schoolTimetable.findUniqueOrThrow({ where: { id }, include: { entries: true } });
    const result = await this.plan(tx, u, {
      name: t.name,
      sectionId: t.sectionId,
      routineId: t.routineId,
      effectiveFrom: iso(t.effectiveFrom),
      effectiveTo: iso(t.effectiveTo),
    });
    await tx.schoolTimetableEntry.createMany({
      data: t.entries.map(({ periodId, assignmentId, dayOfWeek, room, remarks }) => ({
        timetableId: result.id,
        periodId,
        assignmentId,
        dayOfWeek,
        room,
        remarks,
      })),
    });
    return result;
  }
  async transition(tx: Tx, u: User, id: string, action: string) {
    if (action === 'archive') {
      const t = await tx.schoolTimetable.findUniqueOrThrow({ where: { id } });
      if (t.status !== 'PUBLISHED') conflict('Expected published timetable');
      return tx.schoolTimetable.update({
        where: { id },
        data: { status: 'ARCHIVED', archivedAt: new Date(), updatedBy: u.id },
      });
    }
    await this.draft(tx, id);
    await validate(tx, id, true);
    if (action === 'validate') return { id, valid: true };
    return tx.schoolTimetable.update({
      where: { id },
      data: { status: 'PUBLISHED', publishedAt: new Date(), publishedBy: u.id, updatedBy: u.id },
    });
  }
  async entries(tx: Tx, id: string, items: Entry[], edit = false, bulk = false) {
    const timetableId = edit
      ? (await tx.schoolTimetableEntry.findUniqueOrThrow({ where: { id } })).timetableId
      : id;
    await this.draft(tx, timetableId);
    if (!items.length) return tx.schoolTimetableEntry.delete({ where: { id } });
    const rows = items.map((e) => ({
      assignmentId: e.assignmentId,
      dayOfWeek: e.dayOfWeek,
      periodId: e.periodId,
      timetableId,
      room: e.room?.trim() ?? null,
      remarks: e.remarks ?? null,
    }));
    const saved = edit
      ? [await tx.schoolTimetableEntry.update({ where: { id }, data: rows[0] })]
      : await tx.schoolTimetableEntry.createManyAndReturn({ data: rows });
    await validate(tx, timetableId, false);
    return !bulk && saved.length === 1 ? saved[0] : saved;
  }
  async change(tx: Tx, u: User, b: Cover | Exception, id?: string) {
    const e = await tx.schoolTimetableEntry.findUniqueOrThrow({
      where: { id: b.entryId },
      include: {
        period: true,
        assignment: true,
        timetable: { include: { routine: { include: { periods: true } } } },
      },
    });
    const t = e.timetable,
      r = t.routine,
      date = new Date(b.date);
    check(
      t.status === 'PUBLISHED' &&
        inside(date, t) &&
        dow(date) === e.dayOfWeek &&
        b.date >= clock(r.timezone).date,
      'Expected a current or future scheduled date',
    );
    if (
      await tx.schoolCalendarEvent.count({
        where: {
          eventType: 'HOLIDAY',
          status: 'SCHEDULED',
          startDate: { lte: date },
          endDate: { gte: date },
          OR: [{ sectionId: null }, { sectionId: t.sectionId }],
        },
      })
    )
      conflict('School holiday');
    const where = { entryId: e.id, date };
    if ('substituteTeacherId' in b) {
      const staffMemberId = b.substituteTeacherId;
      if (id) await tx.schoolTimetableSubstitution.findFirstOrThrow({ where: { id, ...where } });
      check(
        staffMemberId !== e.assignment.staffMemberId &&
          (await tx.staffSubjectAssignment.count({
            where: {
              staffMemberId,
              sectionId: t.sectionId,
              subjectId: e.assignment.subjectId,
              academicYearId: r.academicYearId,
              staffMember: { status: 'ACTIVE', type: 'TEACHING' },
            },
          })),
        'Ineligible substitute',
      );
      if (
        await tx.staffAttendance.count({
          where: { staffMemberId, attendanceDate: date, status: { in: ['ABSENT', 'EXCUSED'] } },
        })
      )
        conflict('Substitute unavailable');
      if (
        await tx.schoolTimetableException.count({
          where: { ...where, type: { in: ['CANCELLED', 'HALF_DAY'] } },
        })
      )
        conflict('Cancelled period');
      const data = { entryId: b.entryId, substituteTeacherId: b.substituteTeacherId, reason: b.reason, date, assignedBy: u.id, cancelledAt: null };
      const old = await tx.schoolTimetableSubstitution.findUnique({ where: { entryId_date: where } });
      if (old && !id && !old.cancelledAt) conflict('Substitution already exists');
      const result = old
        ? await tx.schoolTimetableSubstitution.update({ where: { id: old.id }, data })
        : await tx.schoolTimetableSubstitution.create({ data });
      await validate(tx, t.id, false);
      return result;
    }
    if (id) await tx.schoolTimetableException.findFirstOrThrow({ where: { id, ...where } });
    if (['CANCELLED', 'HALF_DAY'].includes(b.type)) {
      check(!b.startTime && !b.endTime, 'Cancelled periods cannot be rescheduled');
      if (await tx.schoolTimetableSubstitution.count({ where: { ...where, cancelledAt: null } }))
        conflict('Cancel the substitute assignment first');
    }
    if (b.type === 'RESCHEDULED' || b.startTime || b.endTime) {
      check(
        b.startTime &&
          b.endTime &&
          b.startTime < b.endTime &&
          b.startTime >= r.startTime &&
          b.endTime <= r.endTime,
        'Invalid change hours',
      );
      const times = { startTime: b.startTime, endTime: b.endTime };
      if (
        periodsFor(r, e.dayOfWeek).some(
          (p) => ['ASSEMBLY', 'SHORT_BREAK', 'LUNCH_BREAK'].includes(p.type) && overlaps(p, times),
        )
      )
        conflict('Break overlap');
    }
    const sub = await tx.schoolTimetableSubstitution.findUnique({ where: { entryId_date: where } });
    const staffMemberId = sub && !sub.cancelledAt ? sub.substituteTeacherId : e.assignment.staffMemberId;
    if (
      !['CANCELLED', 'HALF_DAY'].includes(b.type) &&
      (!(await tx.staffMember.count({ where: { id: staffMemberId, status: 'ACTIVE', type: 'TEACHING' } })) ||
        (await tx.staffAttendance.count({
          where: { staffMemberId, attendanceDate: date, status: { in: ['ABSENT', 'EXCUSED'] } },
        })))
    )
      conflict('Assigned teacher unavailable');
    const data = { entryId: b.entryId, type: b.type, reason: b.reason, date, startTime: b.startTime ?? null, endTime: b.endTime ?? null, createdBy: u.id };
    const result = id
      ? await tx.schoolTimetableException.update({ where: { id }, data })
      : await tx.schoolTimetableException.create({ data });
    await validate(tx, t.id, false);
    return result;
  }
  async removeChange(tx: Tx, id: string, cover: boolean) {
    const row = cover
      ? await tx.schoolTimetableSubstitution.findUniqueOrThrow({ where: { id } })
      : await tx.schoolTimetableException.findUniqueOrThrow({ where: { id } });
    const e = await tx.schoolTimetableEntry.findUniqueOrThrow({
      where: { id: row.entryId },
      include: { timetable: { include: { routine: true } } },
    });
    check(
      e.timetable.status === 'PUBLISHED' && iso(row.date) >= clock(e.timetable.routine.timezone).date,
      'Historical change',
    );
    if (cover)
      await tx.schoolTimetableSubstitution.update({ where: { id }, data: { cancelledAt: new Date() } });
    else await tx.schoolTimetableException.delete({ where: { id } });
    await validate(tx, e.timetableId, false);
    return { id };
  }
}

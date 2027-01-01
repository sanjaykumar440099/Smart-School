import {assertOpenSection} from '../students/academic-catalog.service.js';
import type { Prisma } from '@smart-school/database-clients/school';
import {
  checkInWindow,
  workingDay,
  onCampus,
  type CampusFixDto,
  defaultPolicy,
  schoolDay,
  type CheckInPolicyDto,
  type CheckInExtensionDto,
} from './teacher-window.js';
import {
  ConflictException,
  ForbiddenException,
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { AttendanceReportQueryDto } from './dto/attendance-report-query.dto.js';
import type {
  StudentAttendanceRosterQueryDto,
  StaffAttendanceRosterQueryDto,
} from './dto/attendance-roster-query.dto.js';
import type {
  RegisterOwnerDto,
  MarkStaffAttendanceDto,
  MarkStudentAttendanceDto,
} from './dto/mark-attendance.dto.js';

type MarkStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
type DailyCounts = Record<MarkStatus, number>;
const EMPTY_COUNTS = (): DailyCounts => ({ PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 });

@Injectable()
export class AttendanceService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async setRegisterOwner(schoolId: string, actorUserId: string, input: RegisterOwnerDto) {
    const { academicYearId, sectionId, staffMemberId } = input;
    const scope = { academicYearId, sectionId };
    return this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'student-cap:'+schoolId}))`;
        await assertOpenSection(tx,academicYearId,sectionId);
        const staff = await tx.staffMember.findFirst({
          where: { id: staffMemberId, type: 'TEACHING', status: 'ACTIVE', assignments: { some: scope } },
        });
        if (!staff) throw new BadRequestException('Choose an assigned teacher for this section.');
        const previous = await tx.sectionHomeroom.findUnique({ where: { academicYearId_sectionId: scope } });
        const data = { staffMemberId, room: input.room.trim() };
        try {
          const home = await tx.sectionHomeroom.upsert({
            where: { academicYearId_sectionId: scope },
            create: { ...scope, ...data },
            update: data,
          });
          await tx.schoolAuditLog.create({
            data: {
              actorUserId,
              action: 'attendance.owner.set',
              entityType: 'SectionHomeroom',
              entityId: home.id,
              metadata: { ...scope, staffMemberId, previousTeacher: previous?.staffMemberId ?? null },
            },
          });
          return home;
        } catch (error) {
          if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002')
            throw new ConflictException('This room is already assigned for the year.');
          throw error;
        }
      }),
    );
  }

  private async registerOwner(
    db: Prisma.TransactionClient,
    scope: { academicYearId: string; sectionId: string },
  ) {
    const { academicYearId, sectionId } = scope;
    const home = await db.sectionHomeroom.findUnique({
      where: { academicYearId_sectionId: { academicYearId, sectionId } },
    });
    if (home) return home.staffMemberId;
    const teachers = await db.staffMember.findMany({
      where: { type: 'TEACHING', status: 'ACTIVE', assignments: { some: { academicYearId, sectionId } } },
      select: { id: true },
      take: 2,
    });
    return teachers.length === 1 ? teachers[0]?.id : null;
  }

  async studentRoster(
    schoolId: string,
    query: StudentAttendanceRosterQueryDto,
    staffId?: string,
    includeOwners = false,
  ) {
    const attendanceDate = this.parseDate(query.date, 'date');
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [year, section] = await Promise.all([
        client.academicYear.findUnique({
          where: { id: query.academicYearId },
          select: { id: true, name: true },
        }),
        client.section.findUnique({
          where: { id: query.sectionId },
          select: { id: true, name: true, schoolClass: { select: { name: true } } },
        }),
      ]);
      if (!year || !section)
        throw new NotFoundException({
          code: 'ATTENDANCE_SCOPE_NOT_FOUND',
          message: 'Select a valid academic year and class section.',
        });

      const [enrollments, marks] = await Promise.all([
        client.studentEnrollment.findMany({
          where: {
            academicYearId: year.id,
            sectionId: section.id,
            status: 'ACTIVE',
            student: { status: 'ACTIVE' },
          },
          select: {
            student: {
              select: { id: true, admissionNumber: true, firstName: true, middleName: true, lastName: true },
            },
          },
          orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
        }),
        client.studentAttendance.findMany({
          where: { academicYearId: year.id, sectionId: section.id, attendanceDate },
          select: { studentId: true, status: true, note: true, markedAt: true },
        }),
      ]);
      const byStudent = new Map(marks.map((mark) => [mark.studentId, mark]));
      return {
        ...(!staffId && includeOwners
          ? {
              homeroom: await client.sectionHomeroom.findUnique({
                where: { academicYearId_sectionId: { academicYearId: year.id, sectionId: section.id } },
              }),
              teachers: await client.staffMember.findMany({
                where: {
                  status: 'ACTIVE',
                  type: 'TEACHING',
                  assignments: { some: { academicYearId: year.id, sectionId: section.id } },
                },
                select: { id: true, firstName: true, lastName: true, employeeNumber: true },
                orderBy: { firstName: 'asc' },
              }),
            }
          : {}),
        canMark: !!staffId && (await this.registerOwner(client, query)) === staffId,
        date: query.date,
        academicYear: year,
        section,
        students: enrollments.map(({ student }) => ({
          ...student,
          status: byStudent.get(student.id)?.status ?? null,
          note: byStudent.get(student.id)?.note ?? '',
          markedAt: byStudent.get(student.id)?.markedAt ?? null,
        })),
      };
    });
  }

  async markStudents(
    schoolId: string,
    actorUserId: string,
    input: MarkStudentAttendanceDto,
    staffId: string,
  ) {
    const attendanceDate = this.parseDate(input.date, 'date');
    this.ensureUnique(input.records.map(({ studentId }) => studentId));
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [year, section, eligible] = await Promise.all([
        client.academicYear.findUnique({
          where: { id: input.academicYearId },
          select: { id: true, startDate: true, endDate: true },
        }),
        client.section.findUnique({ where: { id: input.sectionId }, select: { id: true } }),
        client.studentEnrollment.findMany({
          where: {
            academicYearId: input.academicYearId,
            sectionId: input.sectionId,
            status: 'ACTIVE',
            student: { status: 'ACTIVE' },
          },
          select: { studentId: true },
        }),
      ]);
      if (!year || !section)
        throw new NotFoundException({
          code: 'ATTENDANCE_SCOPE_NOT_FOUND',
          message: 'Select a valid academic year and class section.',
        });
      if (
        input.date > schoolDay(new Date()) ||
        attendanceDate < year.startDate ||
        attendanceDate > year.endDate
      ) {
        throw new BadRequestException({
          code: 'INVALID_STUDENT_ATTENDANCE_DATE',
          message: 'Select a date in the academic year that is not in the future.',
        });
      }
      const allowed = new Set(eligible.map(({ studentId }) => studentId));
      if (input.records.some(({ studentId }) => !allowed.has(studentId))) {
        throw new BadRequestException({
          code: 'STUDENT_OUTSIDE_ATTENDANCE_ROSTER',
          message:
            'Attendance can only be recorded for active students enrolled in the selected section and year.',
        });
      }
      const counts = EMPTY_COUNTS();
      for (const { status } of input.records) counts[status] += 1;
      await client.$transaction(async (tx) => {
        if ((await this.registerOwner(tx, input)) !== staffId)
          throw new ForbiddenException('Only the designated class teacher can mark this register.');
        const stale = () => new ConflictException('Register changed. Reload before saving.');
        const corrections: { studentId: string; from: string; to: string }[] = [];
        for (const record of [...input.records].sort((a, b) => a.studentId.localeCompare(b.studentId))) {
          const scope = {
            studentId: record.studentId,
            attendanceDate,
            academicYearId: input.academicYearId,
            sectionId: input.sectionId,
          };
          const data = { status: record.status, note: record.note?.trim() || null, markedBy: actorUserId };
          if (!record.expectedMarkedAt) {
            const added = await tx.studentAttendance.createMany({
              data: [{ ...scope, ...data }],
              skipDuplicates: true,
            });
            if (!added.count) throw stale();
            continue;
          }
          const expected = new Date(record.expectedMarkedAt);
          const where = { ...scope, markedAt: { gte: expected, lt: new Date(+expected + 1) } };
          const current = await tx.studentAttendance.findFirst({ where });
          if (!current) throw stale();
          if (current.status === data.status && current.note === data.note) continue;
          if (!input.correctionReason?.trim())
            throw new BadRequestException('Enter a reason for corrections.');
          const updated = await tx.studentAttendance.updateMany({
            where,
            data: { ...data, markedAt: new Date(Math.max(Date.now(), +expected + 1)) },
          });
          if (!updated.count) throw stale();
          corrections.push({ studentId: record.studentId, from: current.status, to: data.status });
        }
        await tx.schoolAuditLog.create({
          data: {
            actorUserId,
            action: 'attendance.students.record',
            entityType: 'StudentAttendance',
            metadata: {
              date: input.date,
              academicYearId: input.academicYearId,
              sectionId: input.sectionId,
              corrections,
              reason: input.correctionReason?.trim() || null,
              records: input.records.length,
              counts,
            },
          },
        });
      });
      return { date: input.date, recordsSaved: input.records.length, counts };
    });
  }

  async setPolicy(schoolId: string, actorUserId: string, input: CheckInPolicyDto) {
    checkInWindow(new Date(), input);
    const data = { startTime: input.startTime, minutes: input.minutes, enabled: input.enabled };
    return this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.$transaction(async (tx) => {
        const policy = await tx.teacherCheckInPolicy.upsert({ where: { id: 1 }, create: data, update: data });
        await tx.schoolAuditLog.create({
          data: {
            actorUserId,
            action: 'attendance.window.update',
            entityType: 'TeacherCheckInPolicy',
            metadata: data,
          },
        });
        return policy;
      }),
    );
  }

  async extend(schoolId: string, actorUserId: string, input: CheckInExtensionDto) {
    const { staffMemberId, minutes } = input;
    return this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.$transaction(async (tx) => {
        const now = new Date();
        const date = schoolDay(now);
        const day = new Date(date);
        const teacher = await tx.staffMember.findFirst({
          where: { id: staffMemberId, type: 'TEACHING', status: 'ACTIVE' },
        });
        if (!teacher) throw new NotFoundException('Active teacher required.');
        const until = new Date(
          Math.min(+now + minutes * 60000, Date.parse(date + 'T00:00:00+05:30') + 86400000),
        );
        await tx.teacherCheckInExtension.upsert({
          where: { staffMemberId_day: { staffMemberId, day } },
          create: { staffMemberId, day, until },
          update: { until },
        });
        await tx.schoolAuditLog.create({
          data: {
            actorUserId,
            action: 'attendance.window.exception',
            entityType: 'StaffMember',
            metadata: { staffMemberId, minutes, until: until.toISOString() },
          },
        });
        return { until };
      }),
    );
  }

  async selfAttendance(
    schoolId: string,
    actorUserId: string,
    staffMemberId: string,
    mark: boolean,
    fix?: CampusFixDto,
  ) {
    return this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.$transaction(async (tx) => {
        const now = new Date();
        const day = new Date(schoolDay(now));
        const policy = await tx.teacherCheckInPolicy.findUnique({ where: { id: 1 } });
        const exception = await tx.teacherCheckInExtension.findUnique({
          where: { staffMemberId_day: { staffMemberId, day } },
        });
        const teacher = await tx.staffMember.findFirst({
          where: { id: staffMemberId, type: 'TEACHING', status: 'ACTIVE', dateOfJoining: { lte: day } },
        });
        const leave = await tx.staffLeaveRequest.findFirst({
          where: { staffMemberId, status: 'APPROVED', fromDate: { lte: day }, toDate: { gte: day } },
          select: { id: true },
        });
        if (!teacher) throw new ForbiddenException();
        const window = checkInWindow(now, policy ?? defaultPolicy, exception?.until);
        const [campus, routines, holiday] = await Promise.all([
          tx.schoolDatabaseMetadata.findUnique({
            where: { schoolId },
            select: { campusLat: true, campusLng: true },
          }),
          tx.schoolRoutine.findMany({
            where: { isActive: true, effectiveFrom: { lte: day }, effectiveTo: { gte: day } },
            select: { workingDays: true },
          }),
          tx.schoolCalendarEvent.findFirst({
            where: {
              eventType: 'HOLIDAY',
              status: 'SCHEDULED',
              sectionId: null,
              startDate: { lte: day },
              endDate: { gte: day },
            },
            select: { id: true },
          }),
        ]);
        const reason = leave
          ? 'leave'
          : !window.extended && !workingDay(day, routines, !!holiday)
            ? 'closedDay'
            : campus?.campusLat == null || campus.campusLng == null
              ? 'noCampus'
              : null;
        if (reason) window.open = false;
        const where = { staffMemberId_attendanceDate: { staffMemberId, attendanceDate: day } };
        const select = { status: true, markedAt: true };
        let record = await tx.staffAttendance.findUnique({ where, select });
        if (mark && !record) {
          if (!window.open) throw new ForbiddenException('Teacher check-in is closed.');
          if (!onCampus(now, campus, fix))
            throw new ForbiddenException('A fresh, accurate campus location is required.');
          const created = await tx.staffAttendance.createMany({
            data: [
              { staffMemberId, attendanceDate: day, markedAt: now, status: 'PRESENT', markedBy: actorUserId },
            ],
            skipDuplicates: true,
          });
          if (created.count)
            await tx.schoolAuditLog.create({
              data: {
                actorUserId,
                action: 'attendance.staff.self',
                entityType: 'StaffMember',
                metadata: { staffMemberId, date: window.date, exception: window.extended },
              },
            });
          record = await tx.staffAttendance.findUniqueOrThrow({ where, select });
        }
        return { ...window, reason, open: window.open && !record, record };
      }),
    );
  }

  async staffRoster(schoolId: string, query: StaffAttendanceRosterQueryDto) {
    const attendanceDate = this.parseDate(query.date, 'date');
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [staff, marks, policy, exceptions] = await Promise.all([
        client.staffMember.findMany({
          where: { status: 'ACTIVE' },
          select: {
            id: true,
            employeeNumber: true,
            firstName: true,
            middleName: true,
            lastName: true,
            type: true,
            designation: true,
            department: true,
          },
          orderBy: [{ type: 'asc' }, { lastName: 'asc' }, { firstName: 'asc' }],
        }),
        client.staffAttendance.findMany({
          where: { attendanceDate },
          select: { staffMemberId: true, status: true, note: true, markedAt: true },
        }),
        client.teacherCheckInPolicy.findUnique({ where: { id: 1 } }),
        client.teacherCheckInExtension.findMany({
          where: { day: attendanceDate, until: { gt: new Date() } },
        }),
      ]);
      const byStaff = new Map(marks.map((mark) => [mark.staffMemberId, mark]));
      return {
        date: query.date,
        policy: policy ?? defaultPolicy,
        today: schoolDay(new Date()),
        staff: staff.map((member) => ({
          ...member,
          until: exceptions.find((x) => x.staffMemberId === member.id)?.until ?? null,
          status: byStaff.get(member.id)?.status ?? null,
          note: byStaff.get(member.id)?.note ?? '',
          markedAt: byStaff.get(member.id)?.markedAt ?? null,
        })),
      };
    });
  }

  async markStaff(schoolId: string, actorUserId: string, input: MarkStaffAttendanceDto) {
    const attendanceDate = this.parseDate(input.date, 'date');
    if (input.date > schoolDay(new Date())) throw new BadRequestException('Cannot mark future attendance.');
    this.ensureUnique(input.records.map(({ staffMemberId }) => staffMemberId));
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const activeStaff = await client.staffMember.findMany({
        where: { id: { in: input.records.map(({ staffMemberId }) => staffMemberId) }, status: 'ACTIVE' },
        select: { id: true },
      });
      const allowed = new Set(activeStaff.map(({ id }) => id));
      if (input.records.some(({ staffMemberId }) => !allowed.has(staffMemberId))) {
        throw new BadRequestException({
          code: 'STAFF_OUTSIDE_ATTENDANCE_ROSTER',
          message: 'Attendance can only be recorded for active staff members.',
        });
      }
      const counts = EMPTY_COUNTS();
      for (const { status } of input.records) counts[status] += 1;
      await client.$transaction(async (tx) => {
        for (const record of input.records) {
          const key = { staffMemberId: record.staffMemberId, attendanceDate };
          const values = {
            status: record.status,
            note: record.note?.trim() || null,
            markedBy: actorUserId,
            markedAt: new Date(),
          };
          const result = record.expectedMarkedAt
            ? await tx.staffAttendance.updateMany({
                where: { ...key, markedAt: new Date(record.expectedMarkedAt) },
                data: values,
              })
            : await tx.staffAttendance.createMany({ data: [{ ...key, ...values }], skipDuplicates: true });
          if (!result.count)
            throw new ConflictException('Attendance changed. Reload the roster before saving.');
        }
        await tx.schoolAuditLog.create({
          data: {
            actorUserId,
            action: 'attendance.staff.record',
            entityType: 'StaffAttendance',
            metadata: {
              date: input.date,
              records: input.records.length,
              counts,
              changes: input.records.map((row) => ({ staffMemberId: row.staffMemberId, status: row.status })),
            },
          },
        });
      });
      return { date: input.date, recordsSaved: input.records.length, counts };
    });
  }

  async report(schoolId: string, query: AttendanceReportQueryDto) {
    const from = this.parseDate(query.from, 'from');
    const to = this.parseDate(query.to, 'to');
    const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000);
    if (days < 0 || days > 365)
      throw new BadRequestException({
        code: 'INVALID_REPORT_RANGE',
        message: 'Choose a date range of at most 366 days.',
      });

    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const grouped =
        query.kind === 'STUDENT'
          ? await client.studentAttendance.groupBy({
              by: ['attendanceDate', 'status'],
              where: {
                attendanceDate: { gte: from, lte: to },
                ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
                ...(query.sectionId ? { sectionId: query.sectionId } : {}),
              },
              _count: { id: true },
            })
          : await client.staffAttendance.groupBy({
              by: ['attendanceDate', 'status'],
              where: { attendanceDate: { gte: from, lte: to } },
              _count: { id: true },
            });
      const daily = new Map<string, DailyCounts>();
      for (const row of grouped) {
        const key = row.attendanceDate.toISOString().slice(0, 10);
        const counts = daily.get(key) ?? EMPTY_COUNTS();
        counts[row.status] += row._count.id;
        daily.set(key, counts);
      }
      const rows = [...daily.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([date, counts]) => ({
          date,
          ...counts,
          totalMarked: counts.PRESENT + counts.ABSENT + counts.LATE + counts.EXCUSED,
        }));
      return { kind: query.kind, from: query.from, to: query.to, rows };
    });
  }

  private parseDate(value: string, field: string): Date {
    const date = new Date(value);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      Number.isNaN(date.getTime()) ||
      date.toISOString().slice(0, 10) !== value
    )
      throw new BadRequestException({ code: 'INVALID_DATE', message: `Enter a valid ${field} date.` });
    return date;
  }

  private ensureUnique(values: string[]): void {
    if (new Set(values).size !== values.length)
      throw new BadRequestException({
        code: 'DUPLICATE_ATTENDANCE_RECORD',
        message: 'An attendance roster cannot contain the same person more than once.',
      });
  }
}

import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@smart-school/database-clients/school';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { AttendanceReportQueryDto } from './dto/attendance-report-query.dto.js';
import type { StudentAttendanceRosterQueryDto, StaffAttendanceRosterQueryDto } from './dto/attendance-roster-query.dto.js';
import type { MarkStaffAttendanceDto, MarkStudentAttendanceDto } from './dto/mark-attendance.dto.js';

type MarkStatus = 'PRESENT' | 'ABSENT' | 'LATE' | 'EXCUSED';
type DailyCounts = Record<MarkStatus, number>;
const EMPTY_COUNTS = (): DailyCounts => ({ PRESENT: 0, ABSENT: 0, LATE: 0, EXCUSED: 0 });

@Injectable()
export class AttendanceService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async studentRoster(schoolId: string, query: StudentAttendanceRosterQueryDto) {
    const attendanceDate = this.parseDate(query.date, 'date');
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [year, section] = await Promise.all([
        client.academicYear.findUnique({ where: { id: query.academicYearId }, select: { id: true, name: true } }),
        client.section.findUnique({ where: { id: query.sectionId }, select: { id: true, name: true, schoolClass: { select: { name: true } } } }),
      ]);
      if (!year || !section) throw new NotFoundException({ code: 'ATTENDANCE_SCOPE_NOT_FOUND', message: 'Select a valid academic year and class section.' });

      const [enrollments, marks] = await Promise.all([
        client.studentEnrollment.findMany({
          where: { academicYearId: year.id, sectionId: section.id, status: 'ACTIVE', student: { status: 'ACTIVE' } },
          select: { student: { select: { id: true, admissionNumber: true, firstName: true, middleName: true, lastName: true } } },
          orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }],
        }),
        client.studentAttendance.findMany({
          where: { academicYearId: year.id, sectionId: section.id, attendanceDate },
          select: { studentId: true, status: true, note: true, markedAt: true },
        }),
      ]);
      const byStudent = new Map(marks.map((mark) => [mark.studentId, mark]));
      return {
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

  async markStudents(schoolId: string, actorUserId: string, input: MarkStudentAttendanceDto) {
    const attendanceDate = this.parseDate(input.date, 'date');
    this.ensureUnique(input.records.map(({ studentId }) => studentId));
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [year, section, eligible] = await Promise.all([
        client.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true } }),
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
      if (!year || !section) throw new NotFoundException({ code: 'ATTENDANCE_SCOPE_NOT_FOUND', message: 'Select a valid academic year and class section.' });
      const allowed = new Set(eligible.map(({ studentId }) => studentId));
      if (input.records.some(({ studentId }) => !allowed.has(studentId))) {
        throw new BadRequestException({ code: 'STUDENT_OUTSIDE_ATTENDANCE_ROSTER', message: 'Attendance can only be recorded for active students enrolled in the selected section and year.' });
      }
      const counts = EMPTY_COUNTS();
      for (const { status } of input.records) counts[status] += 1;
      await client.$transaction(async (tx) => {
        for (const record of input.records) {
          await tx.studentAttendance.upsert({
            where: { studentId_attendanceDate: { studentId: record.studentId, attendanceDate } },
            create: {
              studentId: record.studentId,
              academicYearId: input.academicYearId,
              sectionId: input.sectionId,
              attendanceDate,
              status: record.status,
              note: record.note?.trim() || null,
              markedBy: actorUserId,
            },
            update: {
              academicYearId: input.academicYearId,
              sectionId: input.sectionId,
              status: record.status,
              note: record.note?.trim() || null,
              markedBy: actorUserId,
              markedAt: new Date(),
            },
          });
        }
        await tx.schoolAuditLog.create({
          data: {
            actorUserId,
            action: 'attendance.students.record',
            entityType: 'StudentAttendance',
            metadata: { date: input.date, academicYearId: input.academicYearId, sectionId: input.sectionId, records: input.records.length, counts },
          },
        });
      });
      return { date: input.date, recordsSaved: input.records.length, counts };
    });
  }

  async staffRoster(schoolId: string, query: StaffAttendanceRosterQueryDto) {
    const attendanceDate = this.parseDate(query.date, 'date');
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [staff, marks] = await Promise.all([
        client.staffMember.findMany({
          where: { status: 'ACTIVE' },
          select: { id: true, employeeNumber: true, firstName: true, middleName: true, lastName: true, type: true, designation: true, department: true },
          orderBy: [{ type: 'asc' }, { lastName: 'asc' }, { firstName: 'asc' }],
        }),
        client.staffAttendance.findMany({ where: { attendanceDate }, select: { staffMemberId: true, status: true, note: true, markedAt: true } }),
      ]);
      const byStaff = new Map(marks.map((mark) => [mark.staffMemberId, mark]));
      return {
        date: query.date,
        staff: staff.map((member) => ({
          ...member,
          status: byStaff.get(member.id)?.status ?? null,
          note: byStaff.get(member.id)?.note ?? '',
          markedAt: byStaff.get(member.id)?.markedAt ?? null,
        })),
      };
    });
  }

  async markStaff(schoolId: string, actorUserId: string, input: MarkStaffAttendanceDto) {
    const attendanceDate = this.parseDate(input.date, 'date');
    this.ensureUnique(input.records.map(({ staffMemberId }) => staffMemberId));
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const activeStaff = await client.staffMember.findMany({ where: { id: { in: input.records.map(({ staffMemberId }) => staffMemberId) }, status: 'ACTIVE' }, select: { id: true } });
      const allowed = new Set(activeStaff.map(({ id }) => id));
      if (input.records.some(({ staffMemberId }) => !allowed.has(staffMemberId))) {
        throw new BadRequestException({ code: 'STAFF_OUTSIDE_ATTENDANCE_ROSTER', message: 'Attendance can only be recorded for active staff members.' });
      }
      const counts = EMPTY_COUNTS();
      for (const { status } of input.records) counts[status] += 1;
      await client.$transaction(async (tx) => {
        for (const record of input.records) {
          await tx.staffAttendance.upsert({
            where: { staffMemberId_attendanceDate: { staffMemberId: record.staffMemberId, attendanceDate } },
            create: { staffMemberId: record.staffMemberId, attendanceDate, status: record.status, note: record.note?.trim() || null, markedBy: actorUserId },
            update: { status: record.status, note: record.note?.trim() || null, markedBy: actorUserId, markedAt: new Date() },
          });
        }
        await tx.schoolAuditLog.create({
          data: { actorUserId, action: 'attendance.staff.record', entityType: 'StaffAttendance', metadata: { date: input.date, records: input.records.length, counts } },
        });
      });
      return { date: input.date, recordsSaved: input.records.length, counts };
    });
  }

  async report(schoolId: string, query: AttendanceReportQueryDto) {
    const from = this.parseDate(query.from, 'from');
    const to = this.parseDate(query.to, 'to');
    const days = Math.floor((to.getTime() - from.getTime()) / 86_400_000);
    if (days < 0 || days > 365) throw new BadRequestException({ code: 'INVALID_REPORT_RANGE', message: 'Choose a date range of at most 366 days.' });

    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const grouped = query.kind === 'STUDENT'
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
      const rows = [...daily.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([date, counts]) => ({
        date,
        ...counts,
        totalMarked: counts.PRESENT + counts.ABSENT + counts.LATE + counts.EXCUSED,
      }));
      return { kind: query.kind, from: query.from, to: query.to, rows };
    });
  }

  private parseDate(value: string, field: string): Date {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new BadRequestException({ code: 'INVALID_DATE', message: `Enter a valid ${field} date.` });
    return date;
  }

  private ensureUnique(values: string[]): void {
    if (new Set(values).size !== values.length) throw new BadRequestException({ code: 'DUPLICATE_ATTENDANCE_RECORD', message: 'An attendance roster cannot contain the same person more than once.' });
  }
}

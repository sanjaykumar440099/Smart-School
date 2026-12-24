import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateGuardianLinkDto } from './dto/create-guardian-link.dto.js';
import type { CreateLeaveRequestDto } from './dto/create-leave-request.dto.js';
import type { ReviewLeaveRequestDto } from './dto/review-leave-request.dto.js';

@Injectable()
export class ParentPortalService {
  constructor(
    private readonly tenantDatabases: TenantDatabaseClientManager,
    private readonly platform: PlatformPrismaService,
  ) {}

  async family(schoolId: string, platformUserId: string) {
    const [school, data] = await Promise.all([
      this.platform.school.findUnique({ where: { id: schoolId }, select: { name: true } }),
      this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
        const links = await client.portalGuardianAccount.findMany({ where: { platformUserId }, select: { guardian: { select: { id: true } } } });
        const guardianIds = links.map(({ guardian }) => guardian.id);
        if (!guardianIds.length) return { children: [] };
        const childLinks = await client.studentGuardian.findMany({
          where: { guardianId: { in: guardianIds } },
          select: { student: { select: { id: true } } },
        });
        const studentIds = [...new Set(childLinks.map(({ student }) => student.id))];
        const students = await client.student.findMany({
          where: { id: { in: studentIds }, status: { in: ['ACTIVE', 'GRADUATED'] } },
          select: {
            id: true, admissionNumber: true, firstName: true, middleName: true, lastName: true, status: true,
            enrollments: {
              where: { status: 'ACTIVE' },
              select: { academicYear: { select: { id: true, name: true, isCurrent: true } }, section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } } },
              orderBy: { createdAt: 'desc' },
            },
          },
          orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }],
        });
        const children = await Promise.all(students.map(async (student) => {
          const currentEnrollment = student.enrollments.find(({ academicYear }) => academicYear.isCurrent) ?? student.enrollments[0] ?? null;
          const since = this.dateDaysAgo(30);
          const [attendance, invoices, resultMarks, tasks, materials, leaveRequests] = await Promise.all([
            client.studentAttendance.findMany({ where: { studentId: student.id, attendanceDate: { gte: since } }, orderBy: { attendanceDate: 'desc' }, take: 12, select: { attendanceDate: true, status: true, note: true } }),
            client.feeInvoice.findMany({ where: { studentId: student.id, status:{not:'CANCELLED'} }, include: { academicYear: { select: { name: true } }, payments: { select: { receiptNumber: true, amount: true, refundedAmount: true, status: true, method: true, receivedAt: true }, orderBy: { receivedAt: 'desc' }, take: 3 } }, orderBy: [{ dueDate: 'desc' }, { issuedAt: 'desc' }] }),
            client.examinationMark.findMany({
              where: { studentId: student.id, schedule: { examination: { status: 'COMPLETED', decisions: { none: { studentId:student.id, withheld:true } } } } },
              include: {
                schedule: {
                  include: {
                    subject: { select: { id: true, code: true, name: true } },
                    examination: {
                      include: {
                        academicYear: { select: { id: true, name: true } },
                        gradeBands: { orderBy: { minimumPercent: 'desc' } },
                      },
                    },
                  },
                },
              },
            }),
            currentEnrollment ? client.learningTask.findMany({ where: { academicYearId: currentEnrollment.academicYear.id, sectionId: currentEnrollment.section.id, status: 'PUBLISHED' }, include: { subject: { select: { id: true, code: true, name: true } }, submissions: { where: { studentId: student.id }, select: { status: true, score: true, feedback: true } } }, orderBy: [{ dueDate: 'desc' }, { createdAt: 'desc' }], take: 10 }) : Promise.resolve([]),
            currentEnrollment ? client.learningMaterial.findMany({ where: { academicYearId: currentEnrollment.academicYear.id, sectionId: currentEnrollment.section.id, isArchived: false }, include: { subject: { select: { id: true, code: true, name: true } } }, orderBy: { createdAt: 'desc' }, take: 10 }) : Promise.resolve([]),
            client.studentLeaveRequest.findMany({ where: { studentId: student.id, requestedByUserId: platformUserId }, orderBy: { createdAt: 'desc' }, take: 10 }),
          ]);
          const attendanceSummary = attendance.reduce<Record<string, number>>((counts, row) => { counts[row.status] = (counts[row.status] ?? 0) + 1; return counts; }, {});
          const feeRows = invoices.map((invoice) => ({
            id: invoice.id,
            invoiceNumber: invoice.billingMonth ? invoice.billingMonth+' · '+invoice.feeScope : invoice.invoiceNumber,
            academicYear: invoice.academicYear.name,
            dueDate: invoice.dueDate,
            totalAmount: invoice.totalAmount.toNumber(),
            paidAmount: invoice.paidAmount.toNumber(),
            balance: Math.max(0, invoice.totalAmount.toNumber() - invoice.paidAmount.toNumber()),
            status: invoice.status,
            payments: invoice.payments.map((payment) => ({ ...payment, amount: payment.amount.toNumber(), refundedAmount: payment.refundedAmount.toNumber() })),
          }));
          const results = this.reportResults(resultMarks);
          return {
            student: { id: student.id, admissionNumber: student.admissionNumber, firstName: student.firstName, middleName: student.middleName, lastName: student.lastName, status: student.status },
            enrollment: currentEnrollment,
            attendance: { summary: attendanceSummary, recent: attendance },
            fees: { outstanding: feeRows.reduce((sum, invoice) => sum + invoice.balance, 0), invoices: feeRows.slice(0,10) },
            results,
            learning: {
              tasks: tasks.map((task) => ({ id: task.id, title: task.title, type: task.type, dueDate: task.dueDate, maximumScore: task.maximumScore?.toNumber() ?? null, subject: task.subject, submission: task.submissions[0] ? { status: task.submissions[0].status, score: task.submissions[0].score?.toNumber() ?? null, feedback: task.submissions[0].feedback } : { status: 'PENDING', score: null, feedback: null } })),
              materials,
            },
            leaveRequests,
          };
        }));
        return { children };
      }),
    ]);
    return { schoolName: school?.name ?? 'School', ...data };
  }

  async adminGuardians(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const rows = await client.studentGuardian.findMany({
        select: {
          guardian: { select: { id: true, firstName: true, lastName: true, email: true, phone: true, portalAccounts: { select: { id: true, platformUserId: true, createdAt: true } } } },
          student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } },
        },
        orderBy: [{ guardian: { lastName: 'asc' } }, { student: { lastName: 'asc' } }],
      });
      const grouped = new Map<string, { id: string; firstName: string; lastName: string; email: string | null; phone: string; linkedAccounts: { id: string; platformUserId: string; createdAt: Date }[]; students: typeof rows[number]['student'][] }>();
      for (const row of rows) {
        let guardian = grouped.get(row.guardian.id);
        if (!guardian) {
          guardian = { id: row.guardian.id, firstName: row.guardian.firstName, lastName: row.guardian.lastName, email: row.guardian.email, phone: row.guardian.phone, linkedAccounts: row.guardian.portalAccounts, students: [] };
          grouped.set(row.guardian.id, guardian);
        }
        guardian.students.push(row.student);
      }
      return { items: [...grouped.values()] };
    });
  }

  async linkGuardian(schoolId: string, actorUserId: string, input: CreateGuardianLinkDto) {
    const membership = await this.platform.schoolMembership.findFirst({
      where: { schoolId, platformUserId: input.parentUserId, status: 'ACTIVE', platformUser: { isActive: true }, role: { code: 'PARENT' } },
      select: { platformUser: { select: { email: true } } },
    });
    if (!membership) throw new BadRequestException({ code: 'PARENT_ACCOUNT_REQUIRED', message: 'Choose an active school account with the Parent role.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const guardian = await client.guardian.findUnique({ where: { id: input.guardianId }, select: { id: true, email: true } });
      if (!guardian) throw new NotFoundException({ code: 'GUARDIAN_NOT_FOUND', message: 'The guardian was not found.' });
      if (!guardian.email || guardian.email.trim().toLowerCase() !== membership.platformUser.email.trim().toLowerCase()) {
        throw new BadRequestException({ code: 'GUARDIAN_EMAIL_MISMATCH', message: 'The parent account email must match the guardian email on the student record.' });
      }
      if (!(await client.studentGuardian.findFirst({ where: { guardianId: guardian.id }, select: { studentId: true } }))) {
        throw new BadRequestException({ code: 'GUARDIAN_WITHOUT_STUDENTS', message: 'Link a guardian who is associated with at least one student.' });
      }
      try {
        return await client.$transaction(async (tx) => {
          const link = await tx.portalGuardianAccount.create({ data: { guardianId: guardian.id, platformUserId: input.parentUserId, linkedBy: actorUserId } });
          await tx.schoolAuditLog.create({ data: { actorUserId, action: 'portal.guardian.link', entityType: 'PortalGuardianAccount', entityId: link.id, metadata: { guardianId: guardian.id, parentUserId: input.parentUserId } } });
          return link;
        });
      } catch (error) {
        if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'GUARDIAN_ALREADY_LINKED', message: 'This parent account is already linked to the guardian.' });
        throw error;
      }
    });
  }

  async unlinkGuardian(schoolId: string, actorUserId: string, linkId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const link = await client.portalGuardianAccount.findUnique({ where: { id: linkId }, include: { guardian: { select: { firstName: true, lastName: true } } } });
      if (!link) throw new NotFoundException({ code: 'GUARDIAN_LINK_NOT_FOUND', message: 'The parent access link was not found.' });
      await client.$transaction([
        client.portalGuardianAccount.delete({ where: { id: linkId } }),
        client.schoolAuditLog.create({ data: { actorUserId, action: 'portal.guardian.unlink', entityType: 'PortalGuardianAccount', entityId: linkId, metadata: { guardianId: link.guardianId, parentUserId: link.platformUserId } } }),
      ]);
      return { id: linkId, unlinked: true };
    });
  }

  async createLeaveRequest(schoolId: string, platformUserId: string, input: CreateLeaveRequestDto) {
    const fromDate = this.parseDate(input.fromDate, 'fromDate');
    const toDate = this.parseDate(input.toDate, 'toDate');
    const reason = input.reason.trim();
    if (reason.length < 2) throw new BadRequestException({ code: 'LEAVE_REASON_REQUIRED', message: 'Add a short reason for the leave request.' });
    if (fromDate < this.todayDate()) throw new BadRequestException({ code: 'LEAVE_MUST_BE_FUTURE', message: 'Leave requests must start today or later.' });
    const days = Math.floor((toDate.getTime() - fromDate.getTime()) / 86_400_000) + 1;
    if (days < 1 || days > 31) throw new BadRequestException({ code: 'INVALID_LEAVE_RANGE', message: 'Choose a leave period of 1 to 31 days.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [link, student] = await Promise.all([
        client.portalGuardianAccount.findFirst({ where: { platformUserId, guardian: { students: { some: { studentId: input.studentId } } } }, select: { id: true } }),
        client.student.findUnique({ where: { id: input.studentId }, select: { id: true, status: true } }),
      ]);
      if (!student || student.status !== 'ACTIVE') throw new NotFoundException({ code: 'STUDENT_NOT_FOUND', message: 'The active student was not found.' });
      if (!link) throw new ForbiddenException({ code: 'STUDENT_NOT_LINKED', message: 'This student is not linked to your parent account.' });
      const overlap = await client.studentLeaveRequest.findFirst({ where: { studentId: student.id, status: 'PENDING', fromDate: { lte: toDate }, toDate: { gte: fromDate } }, select: { id: true } });
      if (overlap) throw new ConflictException({ code: 'LEAVE_REQUEST_OVERLAP', message: 'A pending leave request already covers some of those dates.' });
      return client.$transaction(async (tx) => {
        const leave = await tx.studentLeaveRequest.create({ data: { studentId: student.id, requestedByUserId: platformUserId, fromDate, toDate, reason } });
        await tx.schoolAuditLog.create({ data: { actorUserId: platformUserId, action: 'portal.leave.request', entityType: 'StudentLeaveRequest', entityId: leave.id, metadata: { studentId: student.id, fromDate: input.fromDate, toDate: input.toDate } } });
        return leave;
      });
    });
  }

  async adminLeaveRequests(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const items = await client.studentLeaveRequest.findMany({ where: { status: 'PENDING' }, include: { student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true, guardians: { where: { isPrimary: true }, select: { guardian: { select: { firstName: true, lastName: true, email: true, phone: true } } }, take: 1 }, enrollments: { where: { status: 'ACTIVE' }, include: { section: { select: { name: true, schoolClass: { select: { name: true } } } }, academicYear: { select: { name: true, isCurrent: true } } }, take: 1 } } } }, orderBy: [{ fromDate: 'asc' }, { createdAt: 'asc' }] });
      return { items };
    });
  }

  async reviewLeaveRequest(schoolId: string, actorUserId: string, requestId: string, input: ReviewLeaveRequestDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const current = await client.studentLeaveRequest.findUnique({ where: { id: requestId }, select: { id: true, status: true, studentId: true } });
      if (!current) throw new NotFoundException({ code: 'LEAVE_REQUEST_NOT_FOUND', message: 'The leave request was not found.' });
      if (current.status !== 'PENDING') throw new ConflictException({ code: 'LEAVE_REQUEST_ALREADY_REVIEWED', message: 'This leave request has already been reviewed.' });
      return client.$transaction(async (tx) => {
        const result = await tx.studentLeaveRequest.updateMany({ where: { id: requestId, status: 'PENDING' }, data: { status: input.status, reviewedByUserId: actorUserId, reviewedAt: new Date(), reviewNote: input.note?.trim() || null } });
        if (result.count !== 1) throw new ConflictException({ code: 'LEAVE_REQUEST_ALREADY_REVIEWED', message: 'This leave request has already been reviewed.' });
        const reviewed = await tx.studentLeaveRequest.findUniqueOrThrow({ where: { id: requestId } });
        await tx.schoolAuditLog.create({ data: { actorUserId, action: `portal.leave.${input.status.toLowerCase()}`, entityType: 'StudentLeaveRequest', entityId: requestId, metadata: { studentId: current.studentId, note: input.note?.trim() || null } } });
        return reviewed;
      });
    });
  }

  private reportResults(rows: {
    status: string;
    marks: { toNumber(): number } | null;
    schedule: {
      maximumMarks: { toNumber(): number };
      passingMarks: { toNumber(): number };
      subject: { id: string; code: string; name: string };
      examination: { id: string; name: string; endDate: Date; academicYear: { name: string }; gradeBands: { grade: string; minimumPercent: { toNumber(): number } }[] };
    };
  }[]) {
    const exams = new Map<string, { id: string; name: string; academicYear: string; endDate: Date; grades: { grade: string; minimumPercent: number }[]; subjects: { subject: { id: string; code: string; name: string }; marks: number | null; maximumMarks: number; passingMarks: number; status: string }[] }>();
    for (const mark of rows) {
      const schedule = mark.schedule;
      const exam = schedule.examination;
      let record = exams.get(exam.id);
      if (!record) {
        record = { id: exam.id, name: exam.name, academicYear: exam.academicYear.name, endDate: exam.endDate, grades: exam.gradeBands.map((band) => ({ grade: band.grade, minimumPercent: band.minimumPercent.toNumber() })), subjects: [] };
        exams.set(exam.id, record);
      }
      record.subjects.push({ subject: schedule.subject, marks: mark.marks?.toNumber() ?? null, maximumMarks: schedule.maximumMarks.toNumber(), passingMarks: schedule.passingMarks.toNumber(), status: mark.status });
    }
    return [...exams.values()].map((exam) => {
      const eligible = exam.subjects.filter(({ status }) => status !== 'EXCUSED');
      const possible = eligible.reduce((sum, subject) => sum + subject.maximumMarks, 0);
      const earned = eligible.reduce((sum, subject) => sum + (subject.marks ?? 0), 0);
      const percentage = possible ? Math.round((earned / possible) * 10000) / 100 : null;
      return {
        id: exam.id, name: exam.name, academicYear: exam.academicYear, endDate: exam.endDate,
        percentage,
        grade: percentage === null ? null : exam.grades.find(({ minimumPercent }) => percentage >= minimumPercent)?.grade ?? null,
        passed: percentage === null ? null : exam.subjects.every(({ status, marks, passingMarks }) => status === 'EXCUSED' || (marks ?? 0) >= passingMarks),
        subjects: exam.subjects,
      };
    }).sort((left, right) => right.endDate.getTime() - left.endDate.getTime());
  }

  private parseDate(value: string, field: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must use YYYY-MM-DD format.` });
    const result = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(result.getTime()) || result.toISOString().slice(0, 10) !== value) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must be a real calendar date.` });
    return result;
  }

  private todayDate(): Date {
    const today = new Date();
    return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()));
  }

  private dateDaysAgo(days: number): Date {
    const date = this.todayDate();
    date.setUTCDate(date.getUTCDate() - days);
    return date;
  }

  private isUniqueConstraint(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}

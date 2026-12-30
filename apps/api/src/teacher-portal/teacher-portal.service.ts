import { CampusFixDto } from '../attendance/teacher-window.js';
import type { AuthenticatedSchoolRequest } from '../auth/school-access-token.guard.js';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { AttendanceService } from '../attendance/attendance.service.js';
import type { StudentAttendanceRosterQueryDto } from '../attendance/dto/attendance-roster-query.dto.js';
import type { MarkStudentAttendanceDto } from '../attendance/dto/mark-attendance.dto.js';
import { ExaminationsService } from '../examinations/examinations.service.js';
import type { RecordExamMarksDto } from '../examinations/dto/record-exam-marks.dto.js';
import { LearningService } from '../learning/learning.service.js';
import type { CreateLearningTaskDto } from '../learning/dto/create-learning-task.dto.js';
import type { RecordLearningSubmissionsDto } from '../learning/dto/record-learning-submissions.dto.js';

@Injectable()
export class TeacherPortalService {
  constructor(
    private readonly tenantDatabases: TenantDatabaseClientManager,
    private readonly attendance: AttendanceService,
    private readonly learning: LearningService,
    private readonly examinations: ExaminationsService,
  ) {}

  async profile(user: AuthenticatedSchoolRequest['schoolUser'], displayName: string) {
    await this.teacherStaff(user.schoolId, user.teacherStaffId, user.role);
    return this.tenantDatabases.withSchoolClient(user.schoolId, (client) =>
      client.schoolUserProfile.upsert({
        where: { platformUserId: user.id },
        create: { platformUserId: user.id, displayName },
        update: { displayName },
        select: { displayName: true },
      }),
    );
  }

  async overview(schoolId: string, binding: string | null | undefined, role: string, platformUserId: string) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [academicYear, assignments, profile] = await Promise.all([
        client.academicYear.findFirst({
          where: { isCurrent: true },
          select: { id: true, name: true, startDate: true, endDate: true },
        }),
        client.staffSubjectAssignment.findMany({
          where: { staffMemberId: staff.id },
          include: {
            academicYear: { select: { id: true, name: true, isCurrent: true } },
            section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } },
            subject: { select: { id: true, code: true, name: true } },
          },
          orderBy: [
            { academicYear: { startDate: 'desc' } },
            { section: { schoolClass: { sortOrder: 'asc' } } },
            { subject: { name: 'asc' } },
          ],
        }),
        client.schoolUserProfile.findUnique({ where: { platformUserId }, select: { displayName: true } }),
      ]);
      return {
        teacher: {
          displayName: profile?.displayName,
          firstName: staff.firstName,
          lastName: staff.lastName,
          email: staff.email,
        },
        academicYear,
        assignments,
      };
    });
  }

  async selfAttendance(user: AuthenticatedSchoolRequest['schoolUser'], mark: boolean, fix?: CampusFixDto) {
    const staff = await this.teacherStaff(user.schoolId, user.teacherStaffId, user.role);
    return this.attendance.selfAttendance(user.schoolId, user.id, staff.id, mark, fix);
  }

  async attendanceRoster(
    schoolId: string,
    binding: string | null | undefined,
    role: string,
    query: StudentAttendanceRosterQueryDto,
  ) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    await this.assertSectionAssignment(schoolId, staff.id, query.academicYearId, query.sectionId);
    return this.attendance.studentRoster(schoolId, query, staff.id);
  }

  async markAttendance(
    schoolId: string,
    actorUserId: string,
    binding: string | null | undefined,
    role: string,
    input: MarkStudentAttendanceDto,
  ) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    await this.assertSectionAssignment(schoolId, staff.id, input.academicYearId, input.sectionId);
    return this.attendance.markStudents(schoolId, actorUserId, input, staff.id);
  }

  async homework(schoolId: string, binding: string | null | undefined, role: string, actorId: string) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const assignments = await client.staffSubjectAssignment.findMany({
        where: { staffMemberId: staff.id },
        select: { academicYearId: true, sectionId: true, subjectId: true },
      });
      if (!assignments.length) return { tasks: [] };
      const assignmentKeys = new Set(
        assignments.map((item) => this.assignmentKey(item.academicYearId, item.sectionId, item.subjectId)),
      );
      const tasks = await client.learningTask.findMany({
        where: {
          academicYearId: { in: [...new Set(assignments.map(({ academicYearId }) => academicYearId))] },
          sectionId: { in: [...new Set(assignments.map(({ sectionId }) => sectionId))] },
          subjectId: { in: [...new Set(assignments.map(({ subjectId }) => subjectId))] },
        },
        include: {
          translations: { where: { language: 'hi' } },
          academicYear: { select: { id: true, name: true } },
          section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } },
          subject: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      });
      const assignedTasks = tasks.filter((task) =>
        assignmentKeys.has(this.assignmentKey(task.academicYearId, task.sectionId, task.subjectId)),
      );
      const taskIds = assignedTasks.map(({ id }) => id);
      const counts = taskIds.length
        ? await client.learningSubmission.groupBy({
            by: ['taskId', 'status'],
            where: { taskId: { in: taskIds } },
            _count: { id: true },
          })
        : [];
      const countsByTask = new Map<string, Record<string, number>>();
      for (const row of counts) {
        const value = countsByTask.get(row.taskId) ?? {};
        value[row.status] = row._count.id;
        countsByTask.set(row.taskId, value);
      }
      return {
        tasks: assignedTasks.map((task) => ({
          ...task,
          canEdit: task.assignedBy === actorId && task.status === 'DRAFT',
          submissionCounts: countsByTask.get(task.id) ?? {},
        })),
      };
    });
  }

  async createHomework(
    schoolId: string,
    actorUserId: string,
    binding: string | null | undefined,
    role: string,
    input: CreateLearningTaskDto,
  ) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    await this.assertSubjectAssignment(
      schoolId,
      staff.id,
      input.academicYearId,
      input.sectionId,
      input.subjectId,
    );
    return this.learning.createTask(schoolId, actorUserId, input);
  }

  async publishHomework(
    schoolId: string,
    actorUserId: string,
    binding: string | null | undefined,
    role: string,
    taskId: string,
  ) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    await this.assertTaskAssignment(schoolId, staff.id, taskId);
    return this.learning.changeTaskStatus(schoolId, actorUserId, taskId, 'PUBLISHED');
  }

  async homeworkSubmissions(
    schoolId: string,
    binding: string | null | undefined,
    role: string,
    taskId: string,
  ) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    await this.assertTaskAssignment(schoolId, staff.id, taskId);
    return this.learning.submissionRoster(schoolId, taskId);
  }

  async recordHomeworkSubmissions(
    schoolId: string,
    actorUserId: string,
    binding: string | null | undefined,
    role: string,
    taskId: string,
    input: RecordLearningSubmissionsDto,
  ) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    await this.assertTaskAssignment(schoolId, staff.id, taskId);
    return this.learning.recordSubmissions(schoolId, actorUserId, taskId, input);
  }

  async examSchedules(schoolId: string, binding: string | null | undefined, role: string) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const assignments = await client.staffSubjectAssignment.findMany({
        where: { staffMemberId: staff.id },
        select: { academicYearId: true, sectionId: true, subjectId: true },
      });
      if (!assignments.length) return { schedules: [] };
      const assignmentKeys = new Set(
        assignments.map((item) => this.assignmentKey(item.academicYearId, item.sectionId, item.subjectId)),
      );
      const schedules = await client.examSchedule.findMany({
        where: {
          sectionId: { in: [...new Set(assignments.map(({ sectionId }) => sectionId))] },
          subjectId: { in: [...new Set(assignments.map(({ subjectId }) => subjectId))] },
          examination: {
            is: {
              academicYearId: { in: [...new Set(assignments.map(({ academicYearId }) => academicYearId))] },
              status: { not: 'COMPLETED' },
            },
          },
        },
        include: {
          examination: {
            select: {
              id: true,
              name: true,
              academicYearId: true,
              status: true,
              endDate: true,
              academicYear: { select: { name: true } },
            },
          },
          section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } },
          subject: { select: { id: true, code: true, name: true } },
          _count: { select: { marks: true } },
        },
        orderBy: [{ examDate: 'asc' }, { startTime: 'asc' }],
      });
      return {
        schedules: schedules
          .filter(
            (schedule) =>
              schedule.examination.status !== 'COMPLETED' &&
              assignmentKeys.has(
                this.assignmentKey(
                  schedule.examination.academicYearId,
                  schedule.sectionId,
                  schedule.subjectId,
                ),
              ),
          )
          .map((schedule) => ({
            ...schedule,
            maximumMarks: schedule.maximumMarks.toNumber(),
            passingMarks: schedule.passingMarks.toNumber(),
          })),
      };
    });
  }

  async examMarksRoster(
    schoolId: string,
    binding: string | null | undefined,
    role: string,
    scheduleId: string,
  ) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    await this.assertScheduleAssignment(schoolId, staff.id, scheduleId);
    return this.examinations.marksRoster(schoolId, scheduleId);
  }

  async recordExamMarks(
    schoolId: string,
    actorUserId: string,
    binding: string | null | undefined,
    role: string,
    scheduleId: string,
    input: RecordExamMarksDto,
  ) {
    const staff = await this.teacherStaff(schoolId, binding, role);
    await this.assertScheduleAssignment(schoolId, staff.id, scheduleId);
    return this.examinations.recordMarks(schoolId, actorUserId, scheduleId, input);
  }

  async bulletin(user: AuthenticatedSchoolRequest['schoolUser']) {
    const staff = await this.teacherStaff(user.schoolId, user.teacherStaffId, user.role);
    return this.tenantDatabases.withSchoolClient(user.schoolId, async (client) => {
      const sections = await client.staffSubjectAssignment.findMany({
        where: { staffMemberId: staff.id, academicYear: { isCurrent: true } },
        select: { sectionId: true },
      });
      const scope = { in: sections.map((s) => s.sectionId) };
      const include = { translations: { where: { language: 'hi' } } };
      const [notifications, announcements, events] = await Promise.all([
        client.schoolNotification.findMany({
          where: { userId: user.id },
          select: {
            id: true,
            title: true,
            body: true,
            titleHi: true,
            bodyHi: true,
            createdAt: true,
            readAt: true,
          },
          orderBy: { createdAt: 'desc' },
          take: 100,
        }),
        client.schoolAnnouncement.findMany({
          where: {
            status: 'PUBLISHED',
            publishedAt: { lte: new Date() },
            OR: [{ audience: 'SCHOOL' }, { audience: 'SECTION', sectionId: scope }],
          },
          include,
          orderBy: { publishedAt: 'desc' },
          take: 100,
        }),
        client.schoolCalendarEvent.findMany({
          where: { status: 'SCHEDULED', OR: [{ sectionId: null }, { sectionId: scope }] },
          include,
          orderBy: { startDate: 'desc' },
          take: 100,
        }),
      ]);
      return { notifications, announcements, events };
    });
  }

  async materials(user: AuthenticatedSchoolRequest['schoolUser']) {
    const staff = await this.teacherStaff(user.schoolId, user.teacherStaffId, user.role);
    return this.tenantDatabases.withSchoolClient(user.schoolId, async (client) => {
      const assigned = await client.staffSubjectAssignment.findMany({
        where: { staffMemberId: staff.id },
        select: { academicYearId: true, sectionId: true, subjectId: true },
      });
      if (!assigned.length) return [];
      return client.learningMaterial.findMany({
        where: { isArchived: false, OR: assigned.flatMap((a) => [a, { ...a, subjectId: null }]) },
        include: { translations: { where: { language: 'hi' } } },
        orderBy: { createdAt: 'desc' },
      });
    });
  }

  async draft(user: AuthenticatedSchoolRequest['schoolUser'], taskId: string, input?: CreateLearningTaskDto) {
    const staff = await this.teacherStaff(user.schoolId, user.teacherStaffId, user.role);
    await this.assertTaskAssignment(user.schoolId, staff.id, taskId);
    return this.tenantDatabases.withSchoolClient(user.schoolId, (client) =>
      client.$transaction(async (tx) => {
        const where = {
          id: taskId,
          assignedBy: user.id,
          status: 'DRAFT' as const,
          submissions: { none: {} },
        };
        const task = await tx.learningTask.findFirst({ where, include: { academicYear: true } });
        if (!task) throw new ConflictException('Only your own unpublished draft can be changed.');
        if (input) {
          const date = new Date(input.dueDate);
          if (
            this.assignmentKey(input.academicYearId, input.sectionId, input.subjectId) !==
              this.assignmentKey(task.academicYearId, task.sectionId, task.subjectId) ||
            !input.title.trim() ||
            !input.instructions.trim() ||
            date < task.academicYear.startDate ||
            date > task.academicYear.endDate
          )
            throw new BadRequestException('Invalid draft scope or content.');
          const updated = await tx.learningTask.updateMany({
            where,
            data: {
              title: input.title.trim(),
              instructions: input.instructions.trim(),
              dueDate: date,
              type: input.type,
              maximumScore: input.maximumScore ?? null,
            },
          });
          if (!updated.count) throw new ConflictException();
          if (input.titleHi !== undefined || input.instructionsHi !== undefined) {
            const translation = {
              title: input.titleHi?.trim() || null,
              instructions: input.instructionsHi?.trim() || null,
            };
            await tx.learningTaskTranslation.upsert({
              where: { recordId_language: { recordId: taskId, language: 'hi' } },
              create: { recordId: taskId, language: 'hi', ...translation },
              update: translation,
            });
          }
        } else if (!(await tx.learningTask.deleteMany({ where })).count) throw new ConflictException();
        await tx.schoolAuditLog.create({
          data: {
            actorUserId: user.id,
            action: input ? 'learning.draft.edit' : 'learning.draft.delete',
            entityType: 'LearningTask',
            entityId: taskId,
          },
        });
        return { id: taskId };
      }),
    );
  }

  async teacherStaff(schoolId: string, binding: string | null | undefined, role: string) {
    if (role !== 'TEACHER')
      throw new ForbiddenException({
        code: 'TEACHER_ROLE_REQUIRED',
        message: 'A Teacher account is required.',
      });
    if (!binding) throw new ForbiddenException('Ask your school administrator to link your teacher profile.');
    const matches = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.staffMember.findMany({
        where: { id: binding, type: 'TEACHING', status: 'ACTIVE' },
        select: { id: true, firstName: true, lastName: true, email: true },
        take: 2,
      }),
    );
    if (matches.length !== 1)
      throw new ForbiddenException({
        code: 'TEACHER_PROFILE_UNAVAILABLE',
        message: 'This account is not linked to exactly one active teaching staff profile.',
      });
    return matches[0]!;
  }

  private async assertSectionAssignment(
    schoolId: string,
    staffMemberId: string,
    academicYearId: string,
    sectionId: string,
  ) {
    const assigned = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.staffSubjectAssignment.findFirst({
        where: { staffMemberId, academicYearId, sectionId },
        select: { id: true },
      }),
    );
    if (!assigned)
      throw new NotFoundException({
        code: 'TEACHER_SECTION_NOT_ASSIGNED',
        message: 'The class section is not assigned to this teacher for that academic year.',
      });
  }

  private async assertSubjectAssignment(
    schoolId: string,
    staffMemberId: string,
    academicYearId: string,
    sectionId: string,
    subjectId: string,
  ) {
    const assigned = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.staffSubjectAssignment.findUnique({
        where: {
          staffMemberId_subjectId_academicYearId_sectionId: {
            staffMemberId,
            subjectId,
            academicYearId,
            sectionId,
          },
        },
        select: { id: true },
      }),
    );
    if (!assigned)
      throw new NotFoundException({
        code: 'TEACHER_SUBJECT_NOT_ASSIGNED',
        message: 'This subject and class section are not assigned to the teacher for that academic year.',
      });
  }

  private async assertTaskAssignment(schoolId: string, staffMemberId: string, taskId: string) {
    const task = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.learningTask.findUnique({
        where: { id: taskId },
        select: { id: true, academicYearId: true, sectionId: true, subjectId: true },
      }),
    );
    if (!task)
      throw new NotFoundException({
        code: 'LEARNING_TASK_NOT_FOUND',
        message: 'The homework task was not found.',
      });
    await this.assertSubjectAssignment(
      schoolId,
      staffMemberId,
      task.academicYearId,
      task.sectionId,
      task.subjectId,
    );
  }

  private async assertScheduleAssignment(schoolId: string, staffMemberId: string, scheduleId: string) {
    const schedule = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.examSchedule.findUnique({
        where: { id: scheduleId },
        select: {
          id: true,
          sectionId: true,
          subjectId: true,
          examination: { select: { academicYearId: true } },
        },
      }),
    );
    if (!schedule)
      throw new NotFoundException({
        code: 'EXAM_SCHEDULE_NOT_FOUND',
        message: 'The examination schedule was not found.',
      });
    await this.assertSubjectAssignment(
      schoolId,
      staffMemberId,
      schedule.examination.academicYearId,
      schedule.sectionId,
      schedule.subjectId,
    );
  }

  private assignmentKey(academicYearId: string, sectionId: string, subjectId: string): string {
    return `${academicYearId}:${sectionId}:${subjectId}`;
  }
}

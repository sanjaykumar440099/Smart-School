import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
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

  async overview(schoolId: string, email: string, role: string) {
    const staff = await this.teacherStaff(schoolId, email, role);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [academicYear, assignments] = await Promise.all([
        client.academicYear.findFirst({ where: { isCurrent: true }, select: { id: true, name: true, startDate: true, endDate: true } }),
        client.staffSubjectAssignment.findMany({
          where: { staffMemberId: staff.id },
          include: {
            academicYear: { select: { id: true, name: true, isCurrent: true } },
            section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } },
            subject: { select: { id: true, code: true, name: true } },
          },
          orderBy: [{ academicYear: { startDate: 'desc' } }, { section: { schoolClass: { sortOrder: 'asc' } } }, { subject: { name: 'asc' } }],
        }),
      ]);
      return {
        teacher: { firstName: staff.firstName, lastName: staff.lastName, email: staff.email },
        academicYear,
        assignments,
      };
    });
  }

  async attendanceRoster(schoolId: string, email: string, role: string, query: StudentAttendanceRosterQueryDto) {
    const staff = await this.teacherStaff(schoolId, email, role);
    await this.assertSectionAssignment(schoolId, staff.id, query.academicYearId, query.sectionId);
    return this.attendance.studentRoster(schoolId, query);
  }

  async markAttendance(schoolId: string, actorUserId: string, email: string, role: string, input: MarkStudentAttendanceDto) {
    const staff = await this.teacherStaff(schoolId, email, role);
    await this.assertSectionAssignment(schoolId, staff.id, input.academicYearId, input.sectionId);
    return this.attendance.markStudents(schoolId, actorUserId, input);
  }

  async homework(schoolId: string, email: string, role: string) {
    const staff = await this.teacherStaff(schoolId, email, role);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const assignments = await client.staffSubjectAssignment.findMany({ where: { staffMemberId: staff.id }, select: { academicYearId: true, sectionId: true, subjectId: true } });
      if (!assignments.length) return { tasks: [] };
      const assignmentKeys = new Set(assignments.map((item) => this.assignmentKey(item.academicYearId, item.sectionId, item.subjectId)));
      const tasks = await client.learningTask.findMany({
        where: {
          academicYearId: { in: [...new Set(assignments.map(({ academicYearId }) => academicYearId))] },
          sectionId: { in: [...new Set(assignments.map(({ sectionId }) => sectionId))] },
          subjectId: { in: [...new Set(assignments.map(({ subjectId }) => subjectId))] },
        },
        include: {
          academicYear: { select: { id: true, name: true } },
          section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } },
          subject: { select: { id: true, code: true, name: true } },
        },
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
      });
      const assignedTasks = tasks.filter((task) => assignmentKeys.has(this.assignmentKey(task.academicYearId, task.sectionId, task.subjectId)));
      const taskIds = assignedTasks.map(({ id }) => id);
      const counts = taskIds.length
        ? await client.learningSubmission.groupBy({ by: ['taskId', 'status'], where: { taskId: { in: taskIds } }, _count: { id: true } })
        : [];
      const countsByTask = new Map<string, Record<string, number>>();
      for (const row of counts) {
        const value = countsByTask.get(row.taskId) ?? {};
        value[row.status] = row._count.id;
        countsByTask.set(row.taskId, value);
      }
      return {
        tasks: assignedTasks.map((task) => ({ ...task, submissionCounts: countsByTask.get(task.id) ?? {} })),
      };
    });
  }

  async createHomework(schoolId: string, actorUserId: string, email: string, role: string, input: CreateLearningTaskDto) {
    const staff = await this.teacherStaff(schoolId, email, role);
    await this.assertSubjectAssignment(schoolId, staff.id, input.academicYearId, input.sectionId, input.subjectId);
    return this.learning.createTask(schoolId, actorUserId, input);
  }

  async publishHomework(schoolId: string, actorUserId: string, email: string, role: string, taskId: string) {
    const staff = await this.teacherStaff(schoolId, email, role);
    await this.assertTaskAssignment(schoolId, staff.id, taskId);
    return this.learning.changeTaskStatus(schoolId, actorUserId, taskId, 'PUBLISHED');
  }

  async homeworkSubmissions(schoolId: string, email: string, role: string, taskId: string) {
    const staff = await this.teacherStaff(schoolId, email, role);
    await this.assertTaskAssignment(schoolId, staff.id, taskId);
    return this.learning.submissionRoster(schoolId, taskId);
  }

  async recordHomeworkSubmissions(schoolId: string, actorUserId: string, email: string, role: string, taskId: string, input: RecordLearningSubmissionsDto) {
    const staff = await this.teacherStaff(schoolId, email, role);
    await this.assertTaskAssignment(schoolId, staff.id, taskId);
    return this.learning.recordSubmissions(schoolId, actorUserId, taskId, input);
  }

  async examSchedules(schoolId: string, email: string, role: string) {
    const staff = await this.teacherStaff(schoolId, email, role);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const assignments = await client.staffSubjectAssignment.findMany({ where: { staffMemberId: staff.id }, select: { academicYearId: true, sectionId: true, subjectId: true } });
      if (!assignments.length) return { schedules: [] };
      const assignmentKeys = new Set(assignments.map((item) => this.assignmentKey(item.academicYearId, item.sectionId, item.subjectId)));
      const schedules = await client.examSchedule.findMany({
        where: {
          sectionId: { in: [...new Set(assignments.map(({ sectionId }) => sectionId))] },
          subjectId: { in: [...new Set(assignments.map(({ subjectId }) => subjectId))] },
          examination: { is: { academicYearId: { in: [...new Set(assignments.map(({ academicYearId }) => academicYearId))] }, status: { not: 'COMPLETED' } } },
        },
        include: {
          examination: { select: { id: true, name: true, academicYearId: true, status: true, endDate: true, academicYear: { select: { name: true } } } },
          section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } },
          subject: { select: { id: true, code: true, name: true } },
          _count: { select: { marks: true } },
        },
        orderBy: [{ examDate: 'asc' }, { startTime: 'asc' }],
      });
      return {
        schedules: schedules
          .filter((schedule) => schedule.examination.status !== 'COMPLETED'
            && assignmentKeys.has(this.assignmentKey(schedule.examination.academicYearId, schedule.sectionId, schedule.subjectId)))
          .map((schedule) => ({ ...schedule, maximumMarks: schedule.maximumMarks.toNumber(), passingMarks: schedule.passingMarks.toNumber() })),
      };
    });
  }

  async examMarksRoster(schoolId: string, email: string, role: string, scheduleId: string) {
    const staff = await this.teacherStaff(schoolId, email, role);
    await this.assertScheduleAssignment(schoolId, staff.id, scheduleId);
    return this.examinations.marksRoster(schoolId, scheduleId);
  }

  async recordExamMarks(schoolId: string, actorUserId: string, email: string, role: string, scheduleId: string, input: RecordExamMarksDto) {
    const staff = await this.teacherStaff(schoolId, email, role);
    await this.assertScheduleAssignment(schoolId, staff.id, scheduleId);
    return this.examinations.recordMarks(schoolId, actorUserId, scheduleId, input);
  }

  private async teacherStaff(schoolId: string, email: string, role: string) {
    if (role !== 'TEACHER') throw new ForbiddenException({ code: 'TEACHER_ROLE_REQUIRED', message: 'A Teacher account is required.' });
    const matches = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.staffMember.findMany({ where: { email: email.trim().toLowerCase(), type: 'TEACHING', status: 'ACTIVE' }, select: { id: true, firstName: true, lastName: true, email: true }, take: 2 }),
    );
    if (matches.length !== 1) throw new ForbiddenException({ code: 'TEACHER_PROFILE_UNAVAILABLE', message: 'This account is not linked to exactly one active teaching staff profile.' });
    return matches[0]!;
  }

  private async assertSectionAssignment(schoolId: string, staffMemberId: string, academicYearId: string, sectionId: string) {
    const assigned = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.staffSubjectAssignment.findFirst({ where: { staffMemberId, academicYearId, sectionId }, select: { id: true } }),
    );
    if (!assigned) throw new NotFoundException({ code: 'TEACHER_SECTION_NOT_ASSIGNED', message: 'The class section is not assigned to this teacher for that academic year.' });
  }

  private async assertSubjectAssignment(schoolId: string, staffMemberId: string, academicYearId: string, sectionId: string, subjectId: string) {
    const assigned = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.staffSubjectAssignment.findUnique({ where: { staffMemberId_subjectId_academicYearId_sectionId: { staffMemberId, subjectId, academicYearId, sectionId } }, select: { id: true } }),
    );
    if (!assigned) throw new NotFoundException({ code: 'TEACHER_SUBJECT_NOT_ASSIGNED', message: 'This subject and class section are not assigned to the teacher for that academic year.' });
  }

  private async assertTaskAssignment(schoolId: string, staffMemberId: string, taskId: string) {
    const task = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.learningTask.findUnique({ where: { id: taskId }, select: { id: true, academicYearId: true, sectionId: true, subjectId: true } }),
    );
    if (!task) throw new NotFoundException({ code: 'LEARNING_TASK_NOT_FOUND', message: 'The homework task was not found.' });
    await this.assertSubjectAssignment(schoolId, staffMemberId, task.academicYearId, task.sectionId, task.subjectId);
  }

  private async assertScheduleAssignment(schoolId: string, staffMemberId: string, scheduleId: string) {
    const schedule = await this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.examSchedule.findUnique({
        where: { id: scheduleId },
        select: { id: true, sectionId: true, subjectId: true, examination: { select: { academicYearId: true } } },
      }),
    );
    if (!schedule) throw new NotFoundException({ code: 'EXAM_SCHEDULE_NOT_FOUND', message: 'The examination schedule was not found.' });
    await this.assertSubjectAssignment(schoolId, staffMemberId, schedule.examination.academicYearId, schedule.sectionId, schedule.subjectId);
  }

  private assignmentKey(academicYearId: string, sectionId: string, subjectId: string): string {
    return `${academicYearId}:${sectionId}:${subjectId}`;
  }
}

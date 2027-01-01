import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateLearningMaterialDto } from './dto/create-learning-material.dto.js';
import type { CreateLearningTaskDto } from './dto/create-learning-task.dto.js';
import type { RecordLearningSubmissionsDto } from './dto/record-learning-submissions.dto.js';

@Injectable()
export class LearningService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async overview(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [academicYears, classes, subjects, tasks, materials] = await Promise.all([
        client.academicYear.findMany({ orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }], select: { id: true, name: true, startDate: true, endDate: true, isCurrent: true } }),
        client.schoolClass.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, sections: { orderBy: { name: 'asc' }, select: { id: true, name: true } } } }),
        client.subject.findMany({ where:{archivedAt:null}, orderBy: { name: 'asc' }, select: { id: true, code: true, name: true } }),
        client.learningTask.findMany({
          orderBy: [{ dueDate: 'desc' }, { createdAt: 'desc' }],
          include: { translations: true,
            academicYear: { select: { id: true, name: true } },
            section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } },
            subject: { select: { id: true, code: true, name: true } },
          },
        }),
        client.learningMaterial.findMany({
          where: { isArchived: false },
          orderBy: { createdAt: 'desc' },
          include: { translations: true,
            academicYear: { select: { id: true, name: true } },
            section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } },
            subject: { select: { id: true, code: true, name: true } },
          },
        }),
      ]);
      const taskIds = tasks.map(({ id }) => id);
      const grouped = taskIds.length
        ? await client.learningSubmission.groupBy({ by: ['taskId', 'status'], where: { taskId: { in: taskIds } }, _count: { id: true } })
        : [];
      const counts = new Map<string, Record<string, number>>();
      for (const row of grouped) {
        const taskCounts = counts.get(row.taskId) ?? {};
        taskCounts[row.status] = row._count.id;
        counts.set(row.taskId, taskCounts);
      }
      return {
        academicYears,
        classes,
        subjects,
        tasks: tasks.map((task) => ({ ...task, submissionCounts: counts.get(task.id) ?? {} })),
        materials,
      };
    });
  }

  async createTask(schoolId: string, actorUserId: string, input: CreateLearningTaskDto) {
    const dueDate = this.parseDate(input.dueDate, 'dueDate');
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [year, section, subject, subjectAssignment] = await Promise.all([
        client.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true, startDate: true, endDate: true } }),
        client.section.findUnique({ where: { id: input.sectionId }, select: { id: true } }),
        client.subject.findUnique({ where: { id: input.subjectId,archivedAt:null }, select: { id: true } }),
        client.staffSubjectAssignment.findFirst({ where: { academicYearId: input.academicYearId, sectionId: input.sectionId, subjectId: input.subjectId }, select: { id: true } }),
      ]);
      if (!year || !section || !subject) throw new NotFoundException({ code: 'LEARNING_SCOPE_NOT_FOUND', message: 'Select a valid academic year, section, and subject.' });
      if (dueDate < year.startDate || dueDate > year.endDate) throw new BadRequestException({ code: 'TASK_OUTSIDE_ACADEMIC_YEAR', message: 'The task due date must fall within the selected academic year.' });
      if (!subjectAssignment) throw new BadRequestException({ code: 'SUBJECT_NOT_ASSIGNED', message: 'Assign this subject to the selected section for this academic year first.' });
      const task = await client.$transaction(async (tx) => {
        const created = await tx.learningTask.create({
          data: {
            academicYearId: year.id,
            sectionId: section.id,
            subjectId: subject.id,
            translations: input.titleHi?.trim() || input.instructionsHi?.trim() ? { create: { language: 'hi', title: input.titleHi?.trim() || null, instructions: input.instructionsHi?.trim() || null } } : undefined, title: input.title.trim(),
            instructions: input.instructions.trim(),
            type: input.type,
            dueDate,
            maximumScore: input.maximumScore ?? null,
            assignedBy: actorUserId,
          },
          include: { academicYear: { select: { id: true, name: true } }, section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } }, subject: { select: { id: true, code: true, name: true } } },
        });
        await tx.schoolAuditLog.create({ data: { actorUserId, action: 'learning.task.create', entityType: 'LearningTask', entityId: created.id, metadata: { title: created.title, type: created.type, academicYearId: year.id, sectionId: section.id, subjectId: subject.id } } });
        return created;
      });
      return task;
    });
  }

  async changeTaskStatus(schoolId: string, actorUserId: string, taskId: string, status: 'PUBLISHED' | 'CLOSED') {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const task = await client.learningTask.findUnique({ where: { id: taskId }, select: { id: true, status: true, academicYearId: true, sectionId: true } });
      if (!task) throw new NotFoundException({ code: 'LEARNING_TASK_NOT_FOUND', message: 'The learning task was not found.' });
      const expected = status === 'PUBLISHED' ? 'DRAFT' : 'PUBLISHED';
      if (task.status !== expected) throw new ConflictException({ code: 'INVALID_TASK_TRANSITION', message: status === 'PUBLISHED' ? 'Only a draft task can be published.' : 'Only a published task can be closed.' });
      return client.$transaction(async (tx) => {
        const changed = await tx.learningTask.updateMany({ where: { id: taskId, status: expected }, data: { status } });
        if (changed.count !== 1) throw new ConflictException({ code: 'INVALID_TASK_TRANSITION', message: 'The task status changed. Refresh the task and try again.' });
        if (status === 'PUBLISHED') {
          const enrollments = await tx.studentEnrollment.findMany({ where: { academicYearId: task.academicYearId, sectionId: task.sectionId, status: 'ACTIVE', student: { status: 'ACTIVE' } }, select: { studentId: true } });
          if (enrollments.length) await tx.learningSubmission.createMany({ data: enrollments.map(({ studentId }) => ({ taskId, studentId, status: 'PENDING' })), skipDuplicates: true });
        }
        const updated = await tx.learningTask.findUniqueOrThrow({ where: { id: taskId } });
        await tx.schoolAuditLog.create({ data: { actorUserId, action: `learning.task.${status.toLowerCase()}`, entityType: 'LearningTask', entityId: taskId, metadata: { from: task.status, to: status } } });
        return updated;
      });
    });
  }

  async submissionRoster(schoolId: string, taskId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const task = await client.learningTask.findUnique({
        where: { id: taskId },
        include: { academicYear: { select: { id: true, name: true } }, section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } }, subject: { select: { id: true, code: true, name: true } } },
      });
      if (!task) throw new NotFoundException({ code: 'LEARNING_TASK_NOT_FOUND', message: 'The learning task was not found.' });
      const [enrollments, submissions] = await Promise.all([
        client.studentEnrollment.findMany({ where: { academicYearId: task.academicYearId, sectionId: task.sectionId, status: 'ACTIVE', student: { status: 'ACTIVE' } }, select: { student: { select: { id: true, admissionNumber: true, firstName: true, middleName: true, lastName: true } } }, orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }] }),
        client.learningSubmission.findMany({ where: { taskId }, select: { studentId: true, status: true, answerText: true, submittedAt: true, score: true, feedback: true, reviewedAt: true } }),
      ]);
      const byStudent = new Map(submissions.map((submission) => [submission.studentId, submission]));
      return {
        task,
        students: enrollments.map(({ student }) => {
          const submission = byStudent.get(student.id);
          return {
            ...student,
            status: submission?.status ?? 'PENDING',
            answerText: submission?.answerText ?? null,
            submittedAt: submission?.submittedAt ?? null,
            score: submission?.score?.toNumber() ?? null,
            feedback: submission?.feedback ?? '',
            reviewedAt: submission?.reviewedAt ?? null,
          };
        }),
      };
    });
  }

  async recordSubmissions(schoolId: string, actorUserId: string, taskId: string, input: RecordLearningSubmissionsDto) {
    const studentIds = input.records.map(({ studentId }) => studentId);
    if (!studentIds.length) throw new BadRequestException({ code: 'EMPTY_SUBMISSION_UPDATE', message: 'Include at least one student record.' });
    if (new Set(studentIds).size !== studentIds.length) throw new BadRequestException({ code: 'DUPLICATE_STUDENT_SUBMISSION', message: 'Each student can appear only once in a submission update.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const task = await client.learningTask.findUnique({ where: { id: taskId }, select: { id: true, status: true, academicYearId: true, sectionId: true, maximumScore: true } });
      if (!task) throw new NotFoundException({ code: 'LEARNING_TASK_NOT_FOUND', message: 'The learning task was not found.' });
      if (task.status === 'DRAFT') throw new ConflictException({ code: 'TASK_NOT_PUBLISHED', message: 'Publish the task before updating its student submission records.' });
      for (const record of input.records) {
        if (record.score !== undefined && !['SUBMITTED', 'LATE'].includes(record.status)) throw new BadRequestException({ code: 'SCORE_REQUIRES_SUBMISSION', message: 'Only submitted or late work can have a score.' });
        if (record.score !== undefined && task.maximumScore === null) throw new BadRequestException({ code: 'TASK_HAS_NO_SCORE_LIMIT', message: 'Set a maximum score before entering student scores.' });
        if (record.score !== undefined && record.score > (task.maximumScore?.toNumber() ?? 0)) throw new BadRequestException({ code: 'SCORE_EXCEEDS_MAXIMUM', message: `Score cannot exceed ${task.maximumScore?.toString()}.` });
        if (record.status === 'PENDING' && (record.score !== undefined || record.feedback?.trim())) throw new BadRequestException({ code: 'PENDING_RECORD_CANNOT_BE_REVIEWED', message: 'Pending records cannot have a score or feedback.' });
      }
      const roster = await client.studentEnrollment.findMany({ where: { academicYearId: task.academicYearId, sectionId: task.sectionId, status: 'ACTIVE', studentId: { in: studentIds }, student: { status: 'ACTIVE' } }, select: { studentId: true } });
      const allowed = new Set(roster.map(({ studentId }) => studentId));
      if (studentIds.some((studentId) => !allowed.has(studentId))) throw new BadRequestException({ code: 'STUDENT_OUTSIDE_TASK_ROSTER', message: 'Submission records can only be updated for active students on this task roster.' });
      const prior = await client.learningSubmission.findMany({ where: { taskId, studentId: { in: studentIds } }, select: { studentId: true, submittedAt: true } });
      const previousSubmissions = new Map(prior.map((item) => [item.studentId, item.submittedAt]));
      await client.$transaction(async (tx) => {
        for (const record of input.records) {
          const isSubmitted = record.status === 'SUBMITTED' || record.status === 'LATE';
          const hasReview = record.score !== undefined || record.feedback !== undefined || record.status === 'MISSING' || record.status === 'EXCUSED';
          const submittedAt = isSubmitted ? previousSubmissions.get(record.studentId) ?? new Date() : null;
          await tx.learningSubmission.upsert({
            where: { taskId_studentId: { taskId, studentId: record.studentId } },
            create: {
              taskId,
              studentId: record.studentId,
              status: record.status,
              submittedAt,
              score: record.score ?? null,
              feedback: record.feedback?.trim() || null,
              reviewedBy: hasReview ? actorUserId : null,
              reviewedAt: hasReview ? new Date() : null,
            },
            update: {
              status: record.status,
              submittedAt,
              score: record.score ?? null,
              feedback: record.feedback?.trim() || null,
              reviewedBy: hasReview ? actorUserId : null,
              reviewedAt: hasReview ? new Date() : null,
            },
          });
        }
        await tx.schoolAuditLog.create({ data: { actorUserId, action: 'learning.submissions.review', entityType: 'LearningTask', entityId: taskId, metadata: { records: input.records.length, statuses: input.records.reduce<Record<string, number>>((counts, record) => { counts[record.status] = (counts[record.status] ?? 0) + 1; return counts; }, {}) } } });
      });
      return { taskId, recordsSaved: input.records.length };
    });
  }

  async createMaterial(schoolId: string, actorUserId: string, input: CreateLearningMaterialDto) {
    let resourceUrl: URL;
    try { resourceUrl = new URL(input.resourceUrl); }
    catch { throw new BadRequestException({ code: 'INVALID_RESOURCE_URL', message: 'Provide a valid HTTPS learning resource URL.' }); }
    if (resourceUrl.protocol !== 'https:') throw new BadRequestException({ code: 'INVALID_RESOURCE_URL', message: 'Learning resource URLs must use HTTPS.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [year, section, subject] = await Promise.all([
        client.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true } }),
        client.section.findUnique({ where: { id: input.sectionId }, select: { id: true } }),
        input.subjectId ? client.subject.findUnique({ where: { id: input.subjectId,archivedAt:null }, select: { id: true } }) : Promise.resolve(null),
      ]);
      if (!year || !section || (input.subjectId && !subject)) throw new NotFoundException({ code: 'LEARNING_SCOPE_NOT_FOUND', message: 'Select a valid academic year, section, and optional subject.' });
      if (subject) {
        const assignment = await client.staffSubjectAssignment.findFirst({ where: { academicYearId: year.id, sectionId: section.id, subjectId: subject.id }, select: { id: true } });
        if (!assignment) throw new BadRequestException({ code: 'SUBJECT_NOT_ASSIGNED', message: 'Assign this subject to the selected section for this academic year first.' });
      }
      return client.$transaction(async (tx) => {
        const material = await tx.learningMaterial.create({
          data: { academicYearId: year.id, sectionId: section.id, subjectId: subject?.id ?? null, translations: input.titleHi?.trim() || input.descriptionHi?.trim() ? { create: { language: 'hi', title: input.titleHi?.trim() || null, description: input.descriptionHi?.trim() || null } } : undefined, title: input.title.trim(), description: input.description?.trim() || null, resourceUrl: resourceUrl.toString(), createdBy: actorUserId },
          include: { academicYear: { select: { id: true, name: true } }, section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } }, subject: { select: { id: true, code: true, name: true } } },
        });
        await tx.schoolAuditLog.create({ data: { actorUserId, action: 'learning.material.create', entityType: 'LearningMaterial', entityId: material.id, metadata: { title: material.title, academicYearId: year.id, sectionId: section.id, subjectId: subject?.id ?? null, hostname: resourceUrl.hostname } } });
        return material;
      });
    });
  }

  async archiveMaterial(schoolId: string, actorUserId: string, materialId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const material = await client.learningMaterial.findUnique({ where: { id: materialId }, select: { id: true, title: true, isArchived: true } });
      if (!material) throw new NotFoundException({ code: 'LEARNING_MATERIAL_NOT_FOUND', message: 'The learning material was not found.' });
      if (material.isArchived) return { id: material.id, archived: true };
      await client.$transaction([
        client.learningMaterial.update({ where: { id: materialId }, data: { isArchived: true } }),
        client.schoolAuditLog.create({ data: { actorUserId, action: 'learning.material.archive', entityType: 'LearningMaterial', entityId: materialId, metadata: { title: material.title } } }),
      ]);
      return { id: materialId, archived: true };
    });
  }

  private parseDate(value: string, field: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must use YYYY-MM-DD format.` });
    const result = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(result.getTime()) || result.toISOString().slice(0, 10) !== value) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must be a real calendar date.` });
    return result;
  }
}

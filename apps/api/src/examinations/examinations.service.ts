import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateExaminationDto } from './dto/create-examination.dto.js';
import type { CreateExamScheduleDto } from './dto/create-exam-schedule.dto.js';
import type { ExaminationGradeBandsDto, RecordExamMarksDto } from './dto/record-exam-marks.dto.js';

const DEFAULT_GRADE_BANDS = [
  { grade: 'A+', minimumPercent: 90 },
  { grade: 'A', minimumPercent: 80 },
  { grade: 'B', minimumPercent: 70 },
  { grade: 'C', minimumPercent: 60 },
  { grade: 'D', minimumPercent: 50 },
  { grade: 'E', minimumPercent: 40 },
  { grade: 'F', minimumPercent: 0 },
];

@Injectable()
export class ExaminationsService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async overview(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [academicYears, classes, subjects, examinations] = await Promise.all([
        client.academicYear.findMany({ orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }], select: { id: true, name: true, startDate: true, endDate: true, isCurrent: true } }),
        client.schoolClass.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, sections: { orderBy: { name: 'asc' }, select: { id: true, name: true } } } }),
        client.subject.findMany({ where:{archivedAt:null}, orderBy: { name: 'asc' }, select: { id: true, code: true, name: true } }),
        client.examination.findMany({
          orderBy: [{ startDate: 'desc' }, { name: 'asc' }],
          include: {
            academicYear: { select: { id: true, name: true } },
            gradeBands: { orderBy: { minimumPercent: 'desc' } },
            _count: { select: { schedules: true } },
          },
        }),
      ]);
      return { academicYears, classes, subjects, examinations };
    });
  }

  async create(schoolId: string, actorUserId: string, input: CreateExaminationDto) {
    const startDate = this.parseDate(input.startDate, 'startDate');
    const endDate = this.parseDate(input.endDate, 'endDate');
    if (startDate > endDate) throw new BadRequestException({ code: 'INVALID_EXAMINATION_DATES', message: 'The examination end date must be on or after its start date.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const year = await client.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true, startDate: true, endDate: true } });
      if (!year) throw new NotFoundException({ code: 'ACADEMIC_YEAR_NOT_FOUND', message: 'The selected academic year was not found.' });
      if (startDate < year.startDate || endDate > year.endDate) {
        throw new BadRequestException({ code: 'EXAMINATION_OUTSIDE_ACADEMIC_YEAR', message: 'Examination dates must fall within the selected academic year.' });
      }
      try {
        const examination = await client.examination.create({
          data: {
            academicYearId: year.id,
            name: input.name.trim(),
            type: input.type,
            startDate,
            endDate,
            createdBy: actorUserId,
            gradeBands: { create: DEFAULT_GRADE_BANDS },
          },
          include: { academicYear: { select: { id: true, name: true } }, gradeBands: { orderBy: { minimumPercent: 'desc' } } },
        });
        await client.schoolAuditLog.create({
          data: { actorUserId, action: 'examinations.create', entityType: 'Examination', entityId: examination.id, metadata: { name: examination.name, type: examination.type, academicYearId: year.id } },
        });
        return examination;
      } catch (error) {
        if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'EXAMINATION_NAME_EXISTS', message: 'An examination with this name already exists in the selected academic year.' });
        throw error;
      }
    });
  }

  async listSchedules(schoolId: string, examinationId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const examination = await client.examination.findUnique({ where: { id: examinationId }, select: { id: true } });
      if (!examination) throw new NotFoundException({ code: 'EXAMINATION_NOT_FOUND', message: 'The examination was not found.' });
      return client.examSchedule.findMany({
        where: { examinationId },
        orderBy: [{ examDate: 'asc' }, { startTime: 'asc' }],
        include: { subject: { select: { id: true, code: true, name: true } }, section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } }, _count: { select: { marks: true } } },
      });
    });
  }

  async createSchedule(schoolId: string, actorUserId: string, examinationId: string, input: CreateExamScheduleDto) {
    const examDate = this.parseDate(input.examDate, 'examDate');
    if (input.passingMarks > input.maximumMarks) throw new BadRequestException({ code: 'INVALID_MARKS_RANGE', message: 'Passing marks cannot exceed maximum marks.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const examination = await client.examination.findUnique({ where: { id: examinationId }, select: { id: true, academicYearId: true, startDate: true, endDate: true, status: true } });
      if (!examination) throw new NotFoundException({ code: 'EXAMINATION_NOT_FOUND', message: 'The examination was not found.' });
      if (examination.status === 'COMPLETED') throw new ConflictException({ code: 'EXAMINATION_COMPLETED', message: 'Schedules cannot be changed after an examination is completed.' });
      if (examDate < examination.startDate || examDate > examination.endDate) throw new BadRequestException({ code: 'SCHEDULE_OUTSIDE_EXAMINATION', message: 'The schedule date must fall within the examination period.' });
      const [section, subject, assigned, existing] = await Promise.all([
        client.section.findUnique({ where: { id: input.sectionId }, select: { id: true } }),
        client.subject.findUnique({ where: { id: input.subjectId,archivedAt:null }, select: { id: true } }),
        client.staffSubjectAssignment.findFirst({ where: { academicYearId: examination.academicYearId, sectionId: input.sectionId, subjectId: input.subjectId }, select: { id: true } }),
        client.examSchedule.findMany({ where: { sectionId: input.sectionId, examDate }, select: { id: true, startTime: true, durationMinutes: true } }),
      ]);
      if (!section || !subject) throw new NotFoundException({ code: 'EXAM_SCOPE_NOT_FOUND', message: 'Select a valid section and subject.' });
      if (!assigned) throw new BadRequestException({ code: 'SUBJECT_NOT_ASSIGNED', message: 'Assign this subject to the selected section for the examination academic year first.' });
      const requestedStart = this.timeInMinutes(input.startTime);
      const requestedEnd = requestedStart + input.durationMinutes;
      if (requestedEnd > 24 * 60) throw new BadRequestException({ code: 'SCHEDULE_EXCEEDS_DAY', message: 'An examination session must end before midnight.' });
      const overlaps = existing.some((item) => {
        const existingStart = this.timeInMinutes(item.startTime);
        return requestedStart < existingStart + item.durationMinutes && existingStart < requestedEnd;
      });
      if (overlaps) throw new ConflictException({ code: 'EXAM_SCHEDULE_OVERLAP', message: 'This section already has an examination during that time.' });
      try {
        const schedule = await client.examSchedule.create({
          data: { examinationId, sectionId: section.id, subjectId: subject.id, examDate, startTime: input.startTime, durationMinutes: input.durationMinutes, maximumMarks: input.maximumMarks, passingMarks: input.passingMarks },
          include: { subject: { select: { id: true, code: true, name: true } }, section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } } },
        });
        await client.examination.updateMany({ where: { id: examinationId, status: 'DRAFT' }, data: { status: 'SCHEDULED' } });
        await client.schoolAuditLog.create({ data: { actorUserId, action: 'examinations.schedule.create', entityType: 'ExamSchedule', entityId: schedule.id, metadata: { examinationId, sectionId: section.id, subjectId: subject.id, examDate: input.examDate } } });
        return schedule;
      } catch (error) {
        if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'EXAM_SUBJECT_ALREADY_SCHEDULED', message: 'This subject already has a schedule for the selected section and examination.' });
        throw error;
      }
    });
  }

  async marksRoster(schoolId: string, scheduleId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const schedule = await client.examSchedule.findUnique({
        where: { id: scheduleId },
        include: { examination: { select: { id: true, name: true, academicYearId: true, status: true } }, section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } }, subject: { select: { id: true, name: true, code: true } } },
      });
      if (!schedule) throw new NotFoundException({ code: 'EXAM_SCHEDULE_NOT_FOUND', message: 'The examination schedule was not found.' });
      const [enrollments, marks] = await Promise.all([
        client.studentEnrollment.findMany({ where: { academicYearId: schedule.examination.academicYearId, sectionId: schedule.sectionId, status: 'ACTIVE', student: { status: 'ACTIVE' } }, select: { student: { select: { id: true, admissionNumber: true, firstName: true, middleName: true, lastName: true } } }, orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }] }),
        client.examinationMark.findMany({ where: { scheduleId }, select: { studentId: true, marks: true, status: true, note: true, enteredAt: true } }),
      ]);
      const byStudent = new Map(marks.map((mark) => [mark.studentId, mark]));
      return {
        schedule,
        students: enrollments.map(({ student }) => {
          const mark = byStudent.get(student.id);
          return { ...student, marks: mark?.marks?.toNumber() ?? null, status: mark?.status ?? null, note: mark?.note ?? '', enteredAt: mark?.enteredAt ?? null };
        }),
      };
    });
  }

  async recordMarks(schoolId: string, actorUserId: string, scheduleId: string, input: RecordExamMarksDto) {
    const ids = input.records.map(({ studentId }) => studentId);
    if (!ids.length) throw new BadRequestException({ code: 'EMPTY_MARKS_SUBMISSION', message: 'Include at least one student result.' });
    if (new Set(ids).size !== ids.length) throw new BadRequestException({ code: 'DUPLICATE_STUDENT_MARK', message: 'Each student can appear only once in a marks submission.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const schedule = await client.examSchedule.findUnique({ where: { id: scheduleId }, include: { examination: { select: { id: true, academicYearId: true, status: true } } } });
      if (!schedule) throw new NotFoundException({ code: 'EXAM_SCHEDULE_NOT_FOUND', message: 'The examination schedule was not found.' });
      if (schedule.examination.status === 'COMPLETED') throw new ConflictException({ code: 'EXAMINATION_COMPLETED', message: 'Marks cannot be changed after report cards are finalized.' });
      for (const record of input.records) {
        if (record.status === 'SCORED' && record.marks === undefined) throw new BadRequestException({ code: 'MARKS_REQUIRED', message: 'Enter marks for each student with status Scored.' });
        if (record.status !== 'SCORED' && record.marks !== undefined) throw new BadRequestException({ code: 'MARKS_NOT_ALLOWED', message: 'Absent or excused records must not contain marks.' });
        if ((record.marks ?? 0) > schedule.maximumMarks.toNumber()) throw new BadRequestException({ code: 'MARKS_EXCEED_MAXIMUM', message: `Marks cannot exceed ${schedule.maximumMarks.toString()}.` });
      }
      const eligible = await client.studentEnrollment.findMany({ where: { academicYearId: schedule.examination.academicYearId, sectionId: schedule.sectionId, status: 'ACTIVE', studentId: { in: ids }, student: { status: 'ACTIVE' } }, select: { studentId: true } });
      const allowed = new Set(eligible.map(({ studentId }) => studentId));
      if (ids.some((id) => !allowed.has(id))) throw new BadRequestException({ code: 'STUDENT_OUTSIDE_EXAM_ROSTER', message: 'Marks can only be recorded for active students enrolled in this section and academic year.' });
      await client.$transaction(async (tx) => {
        for (const record of input.records) {
          await tx.examinationMark.upsert({
            where: { scheduleId_studentId: { scheduleId, studentId: record.studentId } },
            create: { scheduleId, studentId: record.studentId, status: record.status, marks: record.marks ?? null, note: record.note?.trim() || null, enteredBy: actorUserId },
            update: { status: record.status, marks: record.marks ?? null, note: record.note?.trim() || null, enteredBy: actorUserId, enteredAt: new Date() },
          });
        }
        await tx.examination.updateMany({ where: { id: schedule.examination.id, status: { in: ['DRAFT', 'SCHEDULED'] } }, data: { status: 'MARKS_ENTRY' } });
        await tx.schoolAuditLog.create({ data: { actorUserId, action: 'examinations.marks.record', entityType: 'ExamSchedule', entityId: scheduleId, metadata: { records: input.records.length } } });
      });
      return { scheduleId, recordsSaved: input.records.length };
    });
  }

  async updateGradeBands(schoolId: string, actorUserId: string, examinationId: string, input: ExaminationGradeBandsDto) {
    const bands = input.bands.map((band) => ({ grade: band.grade.trim().toUpperCase(), minimumPercent: band.minimumPercent }));
    if (!bands.length || bands.some(({ grade }) => !/^[A-Z][A-Z0-9+_-]{0,11}$/.test(grade))) throw new BadRequestException({ code: 'INVALID_GRADE_BANDS', message: 'Provide at least one valid grade label using letters, numbers, +, _ or -.' });
    if (new Set(bands.map(({ grade }) => grade)).size !== bands.length || new Set(bands.map(({ minimumPercent }) => minimumPercent)).size !== bands.length) {
      throw new BadRequestException({ code: 'DUPLICATE_GRADE_BAND', message: 'Grade labels and minimum percentages must be unique.' });
    }
    if (!bands.some(({ minimumPercent }) => minimumPercent === 0)) throw new BadRequestException({ code: 'GRADE_ZERO_REQUIRED', message: 'Include a grade band starting at 0% so every result receives a grade.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const exam = await client.examination.findUnique({ where: { id: examinationId }, select: { id: true, status: true } });
      if (!exam) throw new NotFoundException({ code: 'EXAMINATION_NOT_FOUND', message: 'The examination was not found.' });
      if (exam.status === 'COMPLETED') throw new ConflictException({ code: 'EXAMINATION_COMPLETED', message: 'Grade bands cannot change after report cards are finalized.' });
      const saved = await client.$transaction(async (tx) => {
        await tx.examinationGradeBand.deleteMany({ where: { examinationId } });
        await tx.examinationGradeBand.createMany({ data: bands.map((band) => ({ ...band, examinationId })) });
        const rows = await tx.examinationGradeBand.findMany({ where: { examinationId }, orderBy: { minimumPercent: 'desc' } });
        await tx.schoolAuditLog.create({ data: { actorUserId, action: 'examinations.grades.update', entityType: 'Examination', entityId: examinationId, metadata: { bands } } });
        return rows;
      });
      return saved;
    });
  }

  async complete(schoolId: string, actorUserId: string, examinationId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const examination = await client.examination.findUnique({ where: { id: examinationId }, include: { schedules: { select: { id: true, sectionId: true } } } });
      if (!examination) throw new NotFoundException({ code: 'EXAMINATION_NOT_FOUND', message: 'The examination was not found.' });
      if (examination.status === 'COMPLETED') return { id: examinationId, status: 'COMPLETED' };
      if (!examination.schedules.length) throw new ConflictException({ code: 'EXAMINATION_HAS_NO_SCHEDULES', message: 'Add at least one schedule before completing this examination.' });
      const missing: Array<{ sectionId: string; scheduleId: string; count: number }> = [];
      for (const schedule of examination.schedules) {
        const [roster, marks] = await Promise.all([
          client.studentEnrollment.findMany({ where: { academicYearId: examination.academicYearId, sectionId: schedule.sectionId, status: 'ACTIVE', student: { status: 'ACTIVE' } }, select: { studentId: true } }),
          client.examinationMark.findMany({ where: { scheduleId: schedule.id }, select: { studentId: true } }),
        ]);
        const markedStudents = new Set(marks.map(({ studentId }) => studentId));
        const unmarkedCount = roster.filter(({ studentId }) => !markedStudents.has(studentId)).length;
        if (unmarkedCount) missing.push({ sectionId: schedule.sectionId, scheduleId: schedule.id, count: unmarkedCount });
      }
      if (missing.length) throw new ConflictException({ code: 'EXAMINATION_MARKS_INCOMPLETE', message: 'Enter a scored, absent, or excused result for every active student before finalizing report cards.', missing });
      await client.$transaction([
        client.examination.update({ where: { id: examinationId }, data: { status: 'COMPLETED' } }),
        client.schoolAuditLog.create({ data: { actorUserId, action: 'examinations.complete', entityType: 'Examination', entityId: examinationId, metadata: { schedules: examination.schedules.length } } }),
      ]);
      return { id: examinationId, status: 'COMPLETED' };
    });
  }

  async reportCards(schoolId: string, examinationId: string, sectionId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const examination = await client.examination.findUnique({ where: { id: examinationId }, include: { academicYear: { select: { id: true, name: true } }, gradeBands: { orderBy: { minimumPercent: 'desc' } } } });
      if (!examination) throw new NotFoundException({ code: 'EXAMINATION_NOT_FOUND', message: 'The examination was not found.' });
      const section = await client.section.findUnique({ where: { id: sectionId }, select: { id: true, name: true, schoolClass: { select: { name: true } } } });
      if (!section) throw new NotFoundException({ code: 'SECTION_NOT_FOUND', message: 'The selected section was not found.' });
      const [schedules, enrollments] = await Promise.all([
        client.examSchedule.findMany({ where: { examinationId, sectionId }, orderBy: [{ examDate: 'asc' }, { subject: { name: 'asc' } }], include: { subject: { select: { id: true, code: true, name: true } }, marks: { select: { studentId: true, marks: true, status: true } } } }),
        client.studentEnrollment.findMany({ where: { academicYearId: examination.academicYearId, sectionId, status: 'ACTIVE', student: { status: 'ACTIVE' } }, select: { student: { select: { id: true, admissionNumber: true, firstName: true, middleName: true, lastName: true } } }, orderBy: [{ student: { lastName: 'asc' } }, { student: { firstName: 'asc' } }] }),
      ]);
      const students = enrollments.map(({ student }) => {
        const results = schedules.map((schedule) => {
          const mark = schedule.marks.find((item) => item.studentId === student.id);
          return {
            subject: schedule.subject,
            maximumMarks: schedule.maximumMarks.toNumber(),
            passingMarks: schedule.passingMarks.toNumber(),
            marks: mark?.marks?.toNumber() ?? null,
            status: mark?.status ?? null,
          };
        });
        const complete = results.length > 0 && results.every((result) => result.status !== null);
        const eligible = results.filter((result) => result.status !== 'EXCUSED');
        const earned = eligible.reduce((total, result) => total + (result.marks ?? 0), 0);
        const possible = eligible.reduce((total, result) => total + result.maximumMarks, 0);
        const percentage = complete && possible > 0 ? Math.round((earned / possible) * 10000) / 100 : null;
        const grade = percentage === null ? null : examination.gradeBands.find((band) => percentage >= band.minimumPercent.toNumber())?.grade ?? null;
        const passed = complete && results.every((result) => result.status === 'EXCUSED' || (result.marks ?? 0) >= result.passingMarks);
        return { ...student, results, complete, totalMarks: earned, maximumMarks: possible, percentage, grade, passed: complete ? passed : null };
      });
      const completeStudents = students.filter((student) => student.complete);
      const averagePercentage = completeStudents.length ? Math.round((completeStudents.reduce((total, student) => total + (student.percentage ?? 0), 0) / completeStudents.length) * 100) / 100 : null;
      const subjectPerformance = schedules.map((schedule) => {
        const entries = schedule.marks.filter((mark) => mark.status !== 'EXCUSED');
        const values = entries.map((mark) => mark.marks?.toNumber() ?? 0);
        return { subject: schedule.subject, maximumMarks: schedule.maximumMarks.toNumber(), studentsMarked: schedule.marks.length, averageMarks: values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 100) / 100 : null, highestMarks: values.length ? Math.max(...values) : null, lowestMarks: values.length ? Math.min(...values) : null };
      });
      return {
        examination: { id: examination.id, name: examination.name, type: examination.type, status: examination.status, academicYear: examination.academicYear, gradeBands: examination.gradeBands },
        section,
        summary: { students: students.length, complete: completeStudents.length, incomplete: students.length - completeStudents.length, passed: completeStudents.filter((student) => student.passed).length, failed: completeStudents.filter((student) => !student.passed).length, averagePercentage },
        subjectPerformance,
        students,
      };
    });
  }

  private parseDate(value: string, field: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must use YYYY-MM-DD format.` });
    const result = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(result.getTime()) || result.toISOString().slice(0, 10) !== value) throw new BadRequestException({ code: 'INVALID_DATE', message: `${field} must be a real calendar date.` });
    return result;
  }

  private timeInMinutes(value: string): number {
    const [hours, minutes] = value.split(':').map(Number);
    return hours * 60 + minutes;
  }

  private isUniqueConstraint(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}

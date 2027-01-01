import {assertSeat,catalog} from './academic-catalog.service.js';
import {admitFees} from '../fees/ledger.js'
import type { UpdateGuardianContactDto } from './dto/update-guardian-contact.dto.js';
import type { UpdateStudentProfileDto } from './dto/update-student-profile.dto.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@smart-school/database-clients/school';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateAcademicYearDto } from './dto/create-academic-year.dto.js';
import type { CreateClassDto } from './dto/create-class.dto.js';
import type { CreateSectionDto } from './dto/create-section.dto.js';
import { validAadhaarEntry, type CreateStudentDto } from './dto/create-student.dto.js';
import type { StudentQueryDto } from './dto/student-query.dto.js';

const STUDENT_LIST_SELECT = {
  id: true,
  admissionNumber: true,
  firstName: true,
  middleName: true,
  lastName: true,
  dateOfBirth: true,
  gender: true,
  status: true,
  admittedAt: true,
  guardians: {
    where: { isPrimary: true },
    select: { relationship: true, guardian: { select: { firstName: true, lastName: true, phone: true, email: true } } },
    take: 1,
  },
  enrollments: {
    where: { status: 'ACTIVE' as const },
    select: {
      id: true,
      status: true,
      academicYear: { select: { id: true, name: true, isCurrent: true } },
      section: { select: { id: true, name: true, schoolClass: { select: { id: true, name: true } } } },
    },
    orderBy: { createdAt: 'desc' as const },
    take: 1,
  },
} satisfies Prisma.StudentSelect;

const DEFAULT_STUDENT_LIMIT = 300;
const ADMISSION_ALLOWED_SUBSCRIPTION_STATUSES = new Set(['TRIAL', 'ACTIVE']);

@Injectable()
export class StudentsService {
  constructor(
    private readonly tenantDatabases: TenantDatabaseClientManager,
    private readonly platformPrisma: PlatformPrismaService,
  ) {}

  async listAcademicYears(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.academicYear.findMany({ orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] }),
    );
  }

  async createAcademicYear(schoolId: string, actorUserId: string, input: CreateAcademicYearDto, id?:string) {
    const startDate = this.parseDate(input.startDate, 'startDate');
    const endDate = this.parseDate(input.endDate, 'endDate');
    if (endDate <= startDate) throw new BadRequestException({ code: 'INVALID_ACADEMIC_YEAR', message: 'The end date must be after the start date.' });

    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      try {
        return await client.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'student-cap:'+schoolId}))`;
          const old=id?await tx.academicYear.findUnique({where:{id}}):null;
          if(id&&!old) throw new NotFoundException();
          if(old&&(old.closedAt||old.archivedAt||old.endDate.toISOString().slice(0,10)<new Date().toISOString().slice(0,10)))throw new ConflictException('catalog.YEAR_LOCKED');
          if(input.name.trim().length<3)throw new BadRequestException();
          if(await tx.academicYear.findFirst({where:{id:id?{not:id}:undefined,OR:[{startDate:{lte:endDate},endDate:{gte:startDate}},{name:{equals:input.name.trim(),mode:'insensitive'}}]}}))throw new ConflictException('catalog.overlap');
          if (input.isCurrent) await tx.academicYear.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
          if(old&&(old.startDate.getTime()!==startDate.getTime()||old.endDate.getTime()!==endDate.getTime())){
            const used=await tx.academicYear.findUniqueOrThrow({where:{id:old.id},include:{_count:true}});
            if(Object.values(used._count).some(n=>n>0))throw new ConflictException('catalog.IN_USE');
          }
          const data={name:input.name.trim(),startDate,endDate,isCurrent:input.isCurrent||!!old?.isCurrent};
          const year=id?await tx.academicYear.update({where:{id},data}):await tx.academicYear.create({data});
          if(input.sourceYearId){
            const source=await tx.academicYear.findUnique({where:{id:input.sourceYearId}});
            if(id||!source||source.endDate>=startDate)throw new BadRequestException('catalog.overlap');
            const rows=await catalog(tx,source.id);
            await tx.yearClass.createMany({data:rows.map(row=>({yearId:year.id,masterId:row.id,name:row.name,sortOrder:row.sortOrder,archivedAt:row.archived?new Date():null}))});
            await tx.yearSection.createMany({data:rows.flatMap(row=>row.sections.map(item=>({yearId:year.id,masterId:item.id,name:item.name,capacity:input.copyCapacity?item.capacity:null,archivedAt:item.archived?new Date():null})))});
          }
          await tx.schoolAuditLog.create({
            data: { actorUserId, action: input.sourceYearId?'academic-year.rollover':id?'academic-year.update':'academic-year.create', entityType: 'AcademicYear', entityId: year.id, metadata: { name: year.name, isCurrent: year.isCurrent, previousName:old?.name??null,sourceYear:input.sourceYearId??null } },
          });
          return year;
        });
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'ACADEMIC_YEAR_CONFLICT', message: 'An academic year with this name already exists.' });
        throw error;
      }
    });
  }

  async listClasses(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.schoolClass.findMany({ include: { sections: { orderBy: { name: 'asc' } } }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
    );
  }

  async createClass(schoolId: string, actorUserId: string, input: CreateClassDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      try {
        return await client.$transaction(async (tx) => {
          const schoolClass = await tx.schoolClass.create({ data: { name: input.name.trim(), sortOrder: input.sortOrder } });
          await tx.schoolAuditLog.create({
            data: { actorUserId, action: 'class.create', entityType: 'SchoolClass', entityId: schoolClass.id, metadata: { name: schoolClass.name } },
          });
          return schoolClass;
        });
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'CLASS_CONFLICT', message: 'A class with this name already exists.' });
        throw error;
      }
    });
  }

  async createSection(schoolId: string, actorUserId: string, classId: string, input: CreateSectionDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const schoolClass = await client.schoolClass.findUnique({ where: { id: classId }, select: { id: true } });
      if (!schoolClass) throw new NotFoundException({ code: 'CLASS_NOT_FOUND', message: 'The selected class was not found.' });
      try {
        return await client.$transaction(async (tx) => {
          const section = await tx.section.create({ data: { schoolClassId: classId, name: input.name.trim() } });
          await tx.schoolAuditLog.create({
            data: { actorUserId, action: 'section.create', entityType: 'Section', entityId: section.id, metadata: { classId, name: section.name } },
          });
          return section;
        });
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'SECTION_CONFLICT', message: 'A section with this name already exists for the selected class.' });
        throw error;
      }
    });
  }

  async summary(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [students, classes, currentYear] = await Promise.all([
        client.student.count({ where: { status: 'ACTIVE' } }),
        client.schoolClass.count(),
        client.academicYear.findFirst({ where: { isCurrent: true }, select: { id: true, name: true } }),
      ]);
      return { activeStudents: students, classes, currentAcademicYear: currentYear };
    });
  }

  async listStudents(schoolId: string, query: StudentQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.q?.trim();
    const where: Prisma.StudentWhereInput = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.academicYearId || query.sectionId
        ? {
            enrollments: {
              some: {
                status: 'ACTIVE',
                ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
                ...(query.sectionId ? { sectionId: query.sectionId } : {}),
              },
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { admissionNumber: { contains: search, mode: 'insensitive' } },
              { firstName: { contains: search, mode: 'insensitive' } },
              { middleName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [total, items] = await Promise.all([
        client.student.count({ where }),
        client.student.findMany({ where, select: {...STUDENT_LIST_SELECT,enrollments:{...STUDENT_LIST_SELECT.enrollments,where:{status:'ACTIVE',academicYearId:query.academicYearId,sectionId:query.sectionId}}}, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }], skip: (page - 1) * pageSize, take: pageSize }),
      ]);
      if(query.academicYearId){
        const settings=await client.yearSection.findMany({where:{yearId:query.academicYearId,masterId:{in:items.flatMap(s=>s.enrollments.map(e=>e.section.id))}}});
        const grades=await client.yearClass.findMany({where:{yearId:query.academicYearId}});
        for(const student of items)for(const {section} of student.enrollments){
          section.name=settings.find(s=>s.masterId===section.id)?.name??section.name;
          section.schoolClass.name=grades.find(g=>g.masterId===section.schoolClass.id)?.name??section.schoolClass.name;
        }
      }
      return {
        items: items.map(({ guardians, ...student }) => ({ ...student, primaryGuardian: guardians[0] ?? null })),
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
      };
    });
  }

  async createStudent(schoolId: string, actorUserId: string, input: CreateStudentDto) {
    if (!validAadhaarEntry(input.aadhaarAvailable, input.aadhaarNumber)) throw new BadRequestException('Invalid Aadhaar entry.');
    const dateOfBirth = this.parseDate(input.dateOfBirth, 'dateOfBirth');
    const phone = this.normalizePhone(input.guardianPhone);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const section = await client.section.findUnique({ where: { id: input.sectionId }, select: { id: true } });
      if (!section) throw new BadRequestException({ code: 'INVALID_ENROLLMENT', message: 'Select a valid class section.' });
      const year = await client.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true } });
      if (!year) throw new BadRequestException({ code: 'INVALID_ENROLLMENT', message: 'Select a valid academic year.' });

      try {
        return await client.$transaction(async (tx) => {
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`student-cap:${schoolId}`}))`;
          await assertSeat(tx,input.academicYearId,input.sectionId);
          const subscription = await this.platformPrisma.schoolSubscription.findUnique({
            where: { schoolId },
            select: { status: true, endsAt: true, trialEndsAt: true, plan: { select: { studentLimit: true } } },
          });
          const accessEnd = subscription?.status === 'TRIAL' ? subscription.trialEndsAt : subscription?.endsAt;
          if (subscription && (!ADMISSION_ALLOWED_SUBSCRIPTION_STATUSES.has(subscription.status) || (accessEnd && accessEnd <= new Date()))) {
            throw new ConflictException({ code: 'SUBSCRIPTION_INACTIVE', message: 'New admissions are disabled while this school subscription is inactive.' });
          }
          const studentLimit = subscription?.plan.studentLimit ?? DEFAULT_STUDENT_LIMIT;
          const activeStudentCount = await tx.student.count({ where: { status: 'ACTIVE' } });
          if (activeStudentCount >= studentLimit) {
            throw new ConflictException({
              code: 'STUDENT_LIMIT_REACHED',
              message: `This school has reached its limit of ${studentLimit} active students.`,
              studentLimit,
              activeStudentCount,
            });
          }
          const student = await tx.student.create({
            data: {
              aadhaarAvailable: input.aadhaarAvailable,
              aadhaarLastFour: input.aadhaarNumber?.slice(-4) ?? null,
              admissionNumber: input.admissionNumber.trim(),
              firstName: input.firstName.trim(),
              middleName: input.middleName?.trim() || null,
              lastName: input.lastName.trim(),
              dateOfBirth,
              gender: input.gender,
            },
          });
          if (input.admissionCaseId) {
            const linked = await tx.admissionCase.updateMany({
              where: {id: input.admissionCaseId, status: 'APPROVED', studentId: null},
              data: {studentId: student.id, status: 'ADMITTED', followUp: null},
            });
            if (!linked.count) throw new ConflictException('This enquiry is no longer approved for admission.');
          }
          const guardian = await tx.guardian.upsert({
            where: { phone },
            create: {
              firstName: input.guardianFirstName.trim(),
              lastName: input.guardianLastName.trim(),
              phone,
              email: input.guardianEmail?.trim().toLowerCase() || null,
            },
            update: {},
          });
          await tx.studentGuardian.create({
            data: { studentId: student.id, guardianId: guardian.id, relationship: input.guardianRelationship.trim(), isPrimary: true },
          });
          await tx.studentEnrollment.create({
            data: { studentId: student.id, academicYearId: input.academicYearId, sectionId: input.sectionId },
          });
          await admitFees(tx,student.id,input.academicYearId,input.sectionId,actorUserId)
          await tx.schoolAuditLog.create({
            data: {
              actorUserId,
              action: 'student.admit',
              entityType: 'Student',
              entityId: student.id,
              metadata: { admissionNumber: student.admissionNumber, academicYearId: input.academicYearId, sectionId: input.sectionId },
            },
          });
          return tx.student.findUniqueOrThrow({ where: { id: student.id }, select: STUDENT_LIST_SELECT });
        },{timeout:60000});
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'STUDENT_CONFLICT', message: 'This admission number is already registered or the student is already enrolled for that year.' });
        throw error;
      }
    });
  }

  async updateGuardianContact(schoolId: string, actorUserId: string, studentId: string, guardianId: string, input: UpdateGuardianContactDto) {
    const firstName = input.guardianFirstName.trim();
    const lastName = input.guardianLastName.trim();
    if (!firstName || !lastName) throw new BadRequestException({ code: 'INVALID_GUARDIAN_NAME', message: 'Enter the guardian name.' });
    const phone = this.normalizePhone(input.guardianPhone);
    try {
      return await this.tenantDatabases.withSchoolClient(schoolId, client => client.$transaction(async tx => {
        const linkedGuardian = { id: guardianId, students: { some: { studentId } } };
        const result = await tx.guardian.updateMany({
          where: { ...linkedGuardian, updatedAt: new Date(input.expectedUpdatedAt) },
          data: { firstName, lastName, phone, email: input.guardianEmail?.trim().toLowerCase() || null },
        });
        if (!result.count) {
          if (!await tx.guardian.findFirst({ where: linkedGuardian, select: { id: true } })) {
            throw new NotFoundException({ code: 'GUARDIAN_NOT_LINKED', message: 'Guardian is not linked to this student.' });
          }
          throw new ConflictException({ code: 'GUARDIAN_CHANGED', message: 'Reload the student profile before editing.' });
        }
        await tx.schoolAuditLog.create({ data: {
          actorUserId, action: 'guardian.contact.update', entityType: 'Guardian', entityId: guardianId, metadata: { studentId },
        } });
        return { id: guardianId };
      }));
    } catch (error) {
      if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'GUARDIAN_PHONE_TAKEN', message: 'Another guardian uses this phone number.' });
      throw error;
    }
  }

  async updateProfile(schoolId: string, actorUserId: string, id: string, input: UpdateStudentProfileDto) {
    const data = {
      firstName: input.firstName.trim(),
      middleName: input.middleName?.trim() || null,
      lastName: input.lastName.trim(),
      dateOfBirth: this.parseDate(input.dateOfBirth, 'dateOfBirth'),
      gender: input.gender,
    };
    if (!data.firstName || !data.lastName || data.dateOfBirth > new Date()) {
      throw new BadRequestException({ code: 'INVALID_STUDENT_PROFILE', message: 'Check the student name and date of birth.' });
    }
    return this.tenantDatabases.withSchoolClient(schoolId, client => client.$transaction(async tx => {
      const result = await tx.student.updateMany({
        where: { id, updatedAt: new Date(input.expectedUpdatedAt) }, data,
      });
      if (!result.count) {
        if (!await tx.student.findUnique({ where: { id }, select: { id: true } })) {
          throw new NotFoundException({ code: 'STUDENT_NOT_FOUND', message: 'Student not found.' });
        }
        throw new ConflictException({ code: 'STUDENT_PROFILE_CHANGED', message: 'Reopen the profile before saving.' });
      }
      await tx.schoolAuditLog.create({ data: { actorUserId, action: 'student.profile.update', entityType: 'Student', entityId: id } });
      return tx.student.findUniqueOrThrow({ where: { id }, select: {
        firstName: true, middleName: true, lastName: true, dateOfBirth: true, gender: true, updatedAt: true,
      } });
    }));
  }

  async getStudent(schoolId: string, studentId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const student = await client.student.findUnique({ where: { id: studentId }, select: {
        ...STUDENT_LIST_SELECT, aadhaarAvailable: true, aadhaarLastFour: true,
        updatedAt: true,
        guardians: { select: { relationship: true, isPrimary: true, guardian: { select: { id: true, updatedAt: true, firstName: true, lastName: true, phone: true, email: true } } } },
        enrollments: { select: { id: true, status: true, enrolledAt: true, academicYear: { select: { id: true, name: true, startDate: true, endDate: true } }, section: { select: { id: true, name: true, schoolClass: { select: { id: true, name: true } } } } }, orderBy: { createdAt: 'desc' } },
      } });
      if (!student) throw new NotFoundException({ code: 'STUDENT_NOT_FOUND', message: 'The student record was not found.' });
      return student;
    });
  }

  private parseDate(value: string, field: string): Date {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) throw new BadRequestException({ code: 'INVALID_DATE', message: `Enter a valid ${field}.` });
    return date;
  }

  private normalizePhone(value: string): string {
    const compact = value.trim().replace(/[\s().-]/g, '');
    if (!/^\+?[0-9]{7,20}$/.test(compact)) throw new BadRequestException({ code: 'INVALID_GUARDIAN_PHONE', message: 'Enter a valid guardian phone number.' });
    return compact;
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}

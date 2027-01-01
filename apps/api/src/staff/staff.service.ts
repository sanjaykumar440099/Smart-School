import {assertOpenSection} from '../students/academic-catalog.service.js';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@smart-school/database-clients/school';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { EditStaffProfileDto, CreateStaffMemberDto } from './dto/create-staff-member.dto.js';
import type { CreateSubjectDto } from './dto/create-subject.dto.js';
import type { AssignSubjectDto } from './dto/assign-subject.dto.js';
import type { StaffQueryDto } from './dto/staff-query.dto.js';

const STAFF_DIRECTORY_SELECT = {
  id: true,
  employeeNumber: true,
  firstName: true,
  middleName: true,
  lastName: true,
  email: true,
  phone: true,
  type: true,
  designation: true,
  department: true,
  dateOfJoining: true,
  status: true,
  assignments: {
    select: { id: true, subject: { select: { id: true, code: true, name: true } } },
    distinct: ['subjectId'],
  },
} satisfies Prisma.StaffMemberSelect;

@Injectable()
export class StaffService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async summary(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [activeTeachers, activeOtherStaff, subjects, assignments] = await Promise.all([
        client.staffMember.count({ where: { type: 'TEACHING', status: 'ACTIVE' } }),
        client.staffMember.count({ where: { type: 'NON_TEACHING', status: 'ACTIVE' } }),
        client.subject.count(),
        client.staffSubjectAssignment.count(),
      ]);
      return { activeTeachers, activeOtherStaff, subjects, assignments };
    });
  }

  async listSubjects(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, (client) =>
      client.subject.findMany({where:{archivedAt:null}, orderBy: { name: 'asc' } }),
    );
  }

  subjectCatalog(school:string,academicYearId:string){
    return this.tenantDatabases.withSchoolClient(school,db=>db.subject.findMany({orderBy:{name:'asc'},include:{
      assignments:{where:{academicYearId},select:{id:true,staffMemberId:true,staffMember:{select:{firstName:true,lastName:true}},section:{select:{name:true,schoolClass:{select:{name:true}}}}}}
    }}));
  }

  subjectChange(school:string,actorUserId:string,id:string,action:'edit'|'archive'|'restore'|'delete',body?:CreateSubjectDto){
    return this.tenantDatabases.withSchoolClient(school,db=>db.$transaction(async tx=>{
      const old=await tx.subject.findUnique({where:{id},include:{_count:true}});
      if(!old)throw new NotFoundException();
      if(action==='delete'&&Object.values(old._count).some(n=>n>0))throw new ConflictException('IN_USE');
      if(action==='edit'&&(old._count.examSchedules||old._count.learningMaterials||old._count.learningTasks||old._count.assignments))throw new ConflictException('IN_USE');
      if(action==='archive'&&await tx.staffSubjectAssignment.count({where:{subjectId:id,academicYear:{OR:[{isCurrent:true},{endDate:{gte:new Date()}}]}}}))throw new ConflictException('IN_USE');
      if(body&&body.name.trim().length<2)throw new BadRequestException();
      const updated=action==='delete'?await tx.subject.delete({where:{id}}):await tx.subject.update({where:{id},data:body?{name:body.name.trim(),code:body.code.trim().toUpperCase()}:{archivedAt:action==='archive'?new Date():null}});
      await tx.schoolAuditLog.create({data:{actorUserId,entityId:id,entityType:'Subject',action:'subject.'+action,metadata:{previousName:old.name,name:updated.name,previousCode:old.code,code:updated.code}}});
      return updated;
    },{isolationLevel:'Serializable'}).catch((e:unknown)=>{
      if(this.isUniqueConstraintError(e))throw new ConflictException('DUPLICATE');
      if(e instanceof Error&&'code' in e&&['P2003','P2034'].includes(String(e.code)))throw new ConflictException('IN_USE');
      throw e;
    }));
  }

  unassign(school:string,actorUserId:string,staffMemberId:string,id:string){
    return this.tenantDatabases.withSchoolClient(school,db=>db.$transaction(async tx=>{
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'student-cap:'+school}))`;
      const row=await tx.staffSubjectAssignment.findFirst({where:{id,staffMemberId},include:{academicYear:true,_count:true}});
      if(!row)throw new NotFoundException();
      const {academicYearId,sectionId,academicYear}=row;
      if (
        academicYear.closedAt || academicYear.archivedAt ||
        academicYear.endDate.toISOString().slice(0, 10) < new Date().toISOString().slice(0, 10) ||
        row._count.scheduledEntries
      ) throw new ConflictException('IN_USE');

      const scope = { staffMemberId, sectionId, academicYearId };
      const ownsRegister = await tx.sectionHomeroom.count({ where: scope });
      if (ownsRegister && !(await tx.staffSubjectAssignment.count({
        where: { ...scope, id: { not: id } },
      }))) throw new ConflictException('IN_USE');
      await tx.staffSubjectAssignment.delete({where:{id}});
      await tx.schoolAuditLog.create({data:{actorUserId,entityId:id,entityType:'StaffSubjectAssignment',action:'staff.subject.remove',metadata:{staffMemberId,subjectId:row.subjectId,academicYearId,sectionId}}});
      return {id};
    },{isolationLevel:'Serializable'}));
  }

  async createSubject(schoolId: string, actorUserId: string, input: CreateSubjectDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      try {
        return await client.$transaction(async (tx) => {
          const subject = await tx.subject.create({
            data: { code: input.code.trim().toUpperCase(), name: input.name.trim() },
          });
          await tx.schoolAuditLog.create({
            data: { actorUserId, action: 'subject.create', entityType: 'Subject', entityId: subject.id, metadata: { code: subject.code, name: subject.name } },
          });
          return subject;
        });
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'SUBJECT_CONFLICT', message: 'A subject with this name or code already exists.' });
        throw error;
      }
    });
  }

  async listStaff(schoolId: string, query: StaffQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const search = query.q?.trim();
    const where: Prisma.StaffMemberWhereInput = {
      ...(query.type ? { type: query.type } : {}),
      ...(query.status ? { status: query.status } : {}),
      ...(search
        ? {
            OR: [
              { employeeNumber: { contains: search, mode: 'insensitive' } },
              { firstName: { contains: search, mode: 'insensitive' } },
              { middleName: { contains: search, mode: 'insensitive' } },
              { lastName: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [total, items] = await Promise.all([
        client.staffMember.count({ where }),
        client.staffMember.findMany({
          where,
          select: STAFF_DIRECTORY_SELECT,
          orderBy: [{ status: 'asc' }, { lastName: 'asc' }, { firstName: 'asc' }],
          skip: (page - 1) * pageSize,
          take: pageSize,
        }),
      ]);
      return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
    });
  }

  async createStaff(schoolId: string, actorUserId: string, input: CreateStaffMemberDto) {
    const dateOfJoining = new Date(input.dateOfJoining);
    if (Number.isNaN(dateOfJoining.getTime())) throw new BadRequestException({ code: 'INVALID_JOINING_DATE', message: 'Enter a valid joining date.' });
    const phone = this.normalizePhone(input.phone);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      try {
        return await client.$transaction(async (tx) => {
          const member = await tx.staffMember.create({
            data: {
              employeeNumber: input.employeeNumber.trim().toUpperCase(),
              firstName: input.firstName.trim(),
              middleName: input.middleName?.trim() || null,
              lastName: input.lastName.trim(),
              email: input.email?.trim().toLowerCase() || null,
              phone,
              type: input.type,
              designation: input.designation.trim(),
              department: input.department?.trim() || null,
              dateOfJoining,
            },
          });
          await tx.schoolAuditLog.create({
            data: {
              actorUserId,
              action: 'staff.create',
              entityType: 'StaffMember',
              entityId: member.id,
              metadata: { employeeNumber: member.employeeNumber, type: member.type },
            },
          });
          return member;
        });
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'STAFF_CONFLICT', message: 'The employee number or email is already in use.' });
        throw error;
      }
    });
  }

  async updateProfile(school:string,actorUserId:string,id:string,input:EditStaffProfileDto){
    const data={
      firstName:input.firstName.trim(),lastName:input.lastName.trim(),middleName:input.middleName?.trim()||null,
      designation:input.designation.trim(),department:input.department?.trim()||null,phone:this.normalizePhone(input.phone),
      dateOfJoining:new Date(input.dateOfJoining)
    };
    if(!data.firstName||!data.lastName||!data.designation||Number.isNaN(data.dateOfJoining.getTime()))throw new BadRequestException();
    return this.tenantDatabases.withSchoolClient(school,client=>client.$transaction(async tx=>{
      const changed=await tx.staffMember.updateMany({where:{id,updatedAt:new Date(input.expectedUpdatedAt)},data});
      if(!changed.count)throw new ConflictException('Reload this profile before editing.');
      await tx.schoolAuditLog.create({data:{actorUserId,entityType:'StaffMember',entityId:id,action:'staff.profile.edit',metadata:{fields:Object.keys(data)}}});
      return {id};
    }));
  }

  async setLoginEmail(schoolId: string, actorUserId: string, id: string, input: string) {
    const email = input.trim().toLowerCase();
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      try {
        return await client.$transaction(async (tx) => {
          const changed = await tx.staffMember.updateMany({
            where: { id, type: 'TEACHING', status: 'ACTIVE', email: null }, data: { email },
          });
          if (!changed.count) throw new ConflictException('Reload the teacher profile before setting a login email.');
          await tx.schoolAuditLog.create({ data: {
            actorUserId, action: 'staff.login_email.add', entityType: 'StaffMember', entityId: id,
          } });
          return { email };
        });
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException('Email already in use.');
        throw error;
      }
    });
  }

  async getStaff(schoolId: string, staffId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const member = await client.staffMember.findUnique({
        where: { id: staffId },
        include: {
          assignments: {
            include: {
              subject: true,
              academicYear: { select: { id: true, name: true } },
              section: { select: { id: true, name: true, schoolClass: { select: { id: true, name: true } } } },
            },
            orderBy: [{ academicYear: { startDate: 'desc' } }, { subject: { name: 'asc' } }],
          },
        },
      });
      if (!member) throw new NotFoundException({ code: 'STAFF_NOT_FOUND', message: 'The staff record was not found.' });
      return member;
    });
  }

  async assignSubject(schoolId: string, actorUserId: string, staffId: string, input: AssignSubjectDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const staff = await client.staffMember.findUnique({ where: { id: staffId }, select: { id: true, type: true, status: true } });
      if (!staff) throw new NotFoundException({ code: 'STAFF_NOT_FOUND', message: 'The staff record was not found.' });
      if (staff.type !== 'TEACHING') throw new BadRequestException({ code: 'TEACHER_REQUIRED', message: 'Only teaching staff can receive subject assignments.' });
      if (staff.status !== 'ACTIVE') throw new BadRequestException({ code: 'STAFF_NOT_ACTIVE', message: 'Only active teachers can receive subject assignments.' });

      const [subject, year, section] = await Promise.all([
        client.subject.findUnique({ where: { id: input.subjectId, archivedAt:null }, select: { id: true } }),
        client.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true } }),
        client.section.findUnique({ where: { id: input.sectionId }, select: { id: true } }),
      ]);
      if (!subject || !year || !section) throw new BadRequestException({ code: 'INVALID_SUBJECT_ASSIGNMENT', message: 'Select a valid subject, academic year, and class section.' });

      try {
        return await client.$transaction(async (tx) => {
          if(!await tx.subject.findFirst({where:{id:subject.id,archivedAt:null}}))throw new ConflictException('ARCHIVED');
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${'student-cap:'+schoolId}))`;
          await assertOpenSection(tx,year.id,section.id);
          const assignment = await tx.staffSubjectAssignment.create({
            data: { staffMemberId: staff.id, subjectId: subject.id, academicYearId: year.id, sectionId: section.id },
            include: { subject: true, academicYear: { select: { id: true, name: true } }, section: { select: { id: true, name: true, schoolClass: { select: { id: true, name: true } } } } },
          });
          await tx.schoolAuditLog.create({
            data: {
              actorUserId,
              action: 'staff.subject.assign',
              entityType: 'StaffSubjectAssignment',
              entityId: assignment.id,
              metadata: { staffId, subjectId: subject.id, academicYearId: year.id, sectionId: section.id },
            },
          });
          return assignment;
        });
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'ASSIGNMENT_CONFLICT', message: 'This teacher already has that subject in the selected section and academic year.' });
        throw error;
      }
    });
  }

  private normalizePhone(value: string): string {
    const compact = value.trim().replace(/[\s().-]/g, '');
    if (!/^\+?[0-9]{7,20}$/.test(compact)) throw new BadRequestException({ code: 'INVALID_PHONE', message: 'Enter a valid staff phone number.' });
    return compact;
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}

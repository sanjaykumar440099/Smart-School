import { assignStandardMenus } from './registration-menus.js';
import { grantModuleMenus } from './module-menu-access.js';
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { resolveTxt } from 'node:dns/promises';
import { Injectable, BadRequestException, ConflictException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { domainToASCII } from 'node:url';
import * as argon2 from 'argon2';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { validateProductionSecretStore } from '@smart-school/secret-store';
import type { RegisterSchoolDto } from './dto/register-school.dto.js';

export const CORE_MODULES = [
  { code: 'dashboard', displayName: 'Dashboard' },
  { code: 'admissions', displayName: 'Admissions' },
  { code: 'staff', displayName: 'Teacher and staff' },
  { code: 'attendance', displayName: 'Attendance' },
  { code: 'fees', displayName: 'Fees' },
  { code: 'examinations', displayName: 'Examinations' },
  { code: 'learning', displayName: 'Homework and learning' },
  { code: 'portal', displayName: 'Parent and student portal' },
  { code: 'communications', displayName: 'School communications' },
  { code: 'transport', displayName: 'Student transport' },
  { code: 'library', displayName: 'Library' },
  { code: 'inventory', displayName: 'Inventory' },
  { code: 'analytics', displayName: 'Analytics and reports' },
];
export const SCHOOL_ADMIN_PERMISSIONS = [
  { code: 'school:dashboard:read', description: 'View the school dashboard and overview.' },
  { code: 'school:branding:read', description: 'View school branding settings.' },
  { code: 'school:branding:update', description: 'Update this school branding settings.' },
  { code: 'school:members:read', description: 'View school members and roles.' },
  { code: 'school:members:manage', description: 'Invite and manage school members.' },
  { code: 'school:audit:read', description: 'View this school audit events.' },
  { code: 'school:students:read', description: 'View student records and class enrollments.' },
  { code: 'school:students:manage', description: 'Register students and manage academic setup.' },
  { code: 'school:staff:read', description: 'View staff records and subject allocations.' },
  { code: 'school:staff:manage', description: 'Manage staff records and subject allocations.' },
  { code: 'school:attendance:read', description: 'View attendance rosters, summaries, and reports.' },
  { code: 'school:attendance:manage', description: 'Record and update student and staff attendance.' },
  { code: 'school:billing:read', description: 'View this school subscription and proposed pricing terms.' },
  { code: 'school:fees:read', description: 'View fee structures, invoices, payment records, and reports.' },
  { code: 'school:fees:manage', description: 'Configure fees, issue invoices, and record received payments.' },
  { code: 'school:fees:refund:request', description: 'Request a fee refund already issued by the school.' },
  { code: 'school:fees:refund:approve', description: 'Review another school member\'s fee refund request.' },
  { code: 'school:exams:read', description: 'View examinations, marks, report cards, and performance summaries.' },
  { code: 'school:exams:manage', description: 'Create examinations, schedules, grade bands, and enter marks.' },
  { code: 'school:learning:read', description: 'View assignments, learning materials, submission status, and teacher feedback.' },
  { code: 'school:learning:manage', description: 'Create learning tasks and materials, track submissions, and provide feedback.' },
  { code: 'school:portal:read', description: 'View linked child school records and manage leave requests.' },
  { code: 'school:portal:manage', description: 'Manage parent access links and review student leave requests.' },
  { code: 'school:communications:read', description: 'View school announcements, calendar events, messages, and notifications.' },
  { code: 'school:communications:message', description: 'Start or reply to parent-school message threads.' },
  { code: 'school:communications:manage', description: 'Publish announcements, manage calendar events, and respond to parent messages.' },
  { code: 'school:transport:read', description: 'View school transport routes and linked student transport details.' },
  { code: 'school:transport:manage', description: 'Manage transport vehicles, drivers, routes, stops, and student allocations.' },
  { code: 'school:library:read', description: 'View the school library catalog and linked student loans.' },
  { code: 'school:library:manage', description: 'Manage library books, copies, loans, and returns.' },
  { code: 'school:inventory:read', description: 'View school supply stock, storage locations, and movement history.' },
  { code: 'school:inventory:manage', description: 'Manage inventory items, locations, receipts, issues, and stock adjustments.' },
  { code: 'school:analytics:read', description: 'View school-wide analytics and reports.' },
  { code: 'school:analytics:manage', description: 'Manage scheduled school analytics reports.' },
];
const PARENT_PORTAL_PERMISSION_CODES = ['school:portal:read', 'school:communications:read', 'school:communications:message', 'school:transport:read', 'school:library:read'];
const TEACHER_PORTAL_PERMISSION_CODES = [
  'school:teacher:portal:read',
  'school:teacher:attendance:manage',
  'school:teacher:learning:manage',
  'school:teacher:exams:manage',
];
const SCHOOL_FINANCE_PERMISSION_CODES = [
  'school:dashboard:read',
  'school:fees:read',
  'school:fees:manage',
  'school:fees:refund:request',
];

@Injectable()
export class SchoolRegistrationService {
  constructor(private readonly prisma: PlatformPrismaService) {}

  async setModuleEnabled(schoolId: string, moduleCode: string, enabled: boolean, actorUserId: string, grantAdminMenus = false) {
    if (!/^[a-z][a-z0-9-]{1,63}$/.test(moduleCode)) {
      throw new BadRequestException({ code: 'INVALID_MODULE_CODE', message: 'The module code is invalid.' });
    }
    const module = await this.prisma.platformModule.findUnique({
      where: { code: moduleCode },
      select: { code: true, isAvailable: true },
    });
    if (!module) throw new NotFoundException({ code: 'MODULE_NOT_FOUND', message: 'The requested school module was not found.' });
    if (enabled && !module.isAvailable) {
      throw new ConflictException({ code: 'MODULE_UNAVAILABLE', message: 'This module is currently unavailable on the platform.' });
    }
    const school = await this.prisma.school.findUnique({ where: { id: schoolId }, select: { id: true } });
    if (!school) throw new NotFoundException({ code: 'SCHOOL_NOT_FOUND', message: 'The school was not found.' });

    return this.prisma.$transaction(async (tx) => {
      const setting = await tx.schoolModule.upsert({
        where: { schoolId_moduleCode: { schoolId, moduleCode } },
        create: { schoolId, moduleCode, enabled },
        update: { enabled },
        select: { schoolId: true, moduleCode: true, enabled: true },
      });
      const addedPermissions = enabled && grantAdminMenus ? await grantModuleMenus(tx, schoolId, moduleCode) : [];
      await tx.platformAuditLog.create({
        data: {
          actorUserId,
          schoolId,
          action: enabled ? 'school.module.enable' : 'school.module.disable',
          entityType: 'SchoolModule',
          entityId: `${schoolId}:${moduleCode}`,
          metadata: { moduleCode, enabled, addedPermissions },
        },
      });
      return setting;
    });
  }

  async register(input: RegisterSchoolDto, idempotencyKey: string, actorUserId: string) {
    try {
      validateProductionSecretStore();
    } catch (error) {
      throw new ServiceUnavailableException({
        code: 'SECRET_STORE_UNAVAILABLE',
        message:
          error instanceof Error
            ? error.message
            : 'A production-capable secret store is required.',
      });
    }
    if (!/^[a-zA-Z0-9_-]{16,128}$/.test(idempotencyKey)) {
      throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'A valid Idempotency-Key header is required.' });
    }

    const key = process.env.JWT_ACCESS_SECRET;
    if (!key) throw new ServiceUnavailableException('Registration signing key is unavailable.');
    const fields = Object.entries(input).filter(([, value]) => value !== undefined).sort(([a], [b]) => a.localeCompare(b));
    const requestFingerprint = createHmac('sha256', key).update(JSON.stringify([actorUserId, fields])).digest('hex');
    const existingJob = await this.prisma.provisioningJob.findUnique({
      where: { idempotencyKey },
      select: { id: true, schoolId: true, status: true, requestFingerprint: true },
    });
    if (existingJob) {
      if (existingJob.requestFingerprint !== requestFingerprint) {
        throw new ConflictException('This registration key was already used. Review the existing school before starting another registration.');
      }
      return {
        schoolId: existingJob.schoolId,
        provisioningJobId: existingJob.id,
        status: existingJob.status,
      };
    }

    const hostname = this.normalizeHostname(input.hostname);
    const schoolId = randomUUID();
    const jobId = randomUUID();
    const databaseName = `ss_${schoolId.replaceAll('-', '')}`;
    const databaseSecretRef = `local-secret://school/${schoolId}`;
    const verificationToken = randomBytes(32).toString('base64url');
    const verificationTokenHash = this.hash(verificationToken);
    const adminEmail = input.adminEmail.trim().toLowerCase();
    const passwordHash = input.adminInitialPassword ? await argon2.hash(input.adminInitialPassword, {
      type: argon2.argon2id,
      memoryCost: 65_536,
      timeCost: 3,
      parallelism: 1,
      hashLength: 32,
    }) : null;


    try {
      await this.prisma.$transaction(async (tx) => {
        for (const module of CORE_MODULES) {
          await tx.platformModule.upsert({
            where: { code: module.code },
            create: { ...module, isAvailable: true },
            update: { displayName: module.displayName },
          });
        }
        // Include optional modules added by migrations, without re-enabling retired ones.
        const available = await tx.platformModule.findMany({
          where: { isAvailable: true },
          select: { code: true },
          orderBy: { code: 'asc' },
        });
        const moduleCodes = available.map(({ code }) => code);
        for (const permission of SCHOOL_ADMIN_PERMISSIONS) {
          await tx.permission.upsert({
            where: { code: permission.code },
            create: permission,
            update: { description: permission.description },
          });
        }

        const existingUser = await tx.platformUser.findUnique({ where: { email: adminEmail } });
        let adminUserId = existingUser?.id;
        if (existingUser?.platformRole) {
          throw new ConflictException({ code: 'ADMIN_EMAIL_IN_USE', message: 'The admin email is already a platform account.' });
        }
        if (!existingUser) {
          if (!passwordHash) {
            throw new ConflictException({ code: 'ADMIN_PASSWORD_REQUIRED', message: 'Provide an initial password for a new school admin.' });
          }
          const user = await tx.platformUser.create({
            data: {
              email: adminEmail,
              passwordHash,
              firstName: input.adminFirstName.trim(),
              lastName: input.adminLastName.trim(),
            },
            select: { id: true },
          });
          adminUserId = user.id;
        }
        if (!adminUserId) throw new Error('School administrator identity was not created.');

        await tx.school.create({
          data: {
            id: schoolId,
            name: input.name.trim(),
            slug: input.slug,
            databaseName,
            databaseSecretRef,
            databaseServerRef: 'local-postgres',
            status: 'PROVISIONING',
            onboardingProfile: {
              ...(input.schoolType ? { schoolType: input.schoolType } : {}),
              ...(input.address ? { address: input.address } : {}),
              ...(input.state ? { state: input.state } : {}),
              ...(input.district ? { district: input.district } : {}),
              ...(input.pinCode ? { pinCode: input.pinCode } : {}),
              ...(input.academicSession ? { academicSession: input.academicSession } : {}),
              ...(input.adminMobile ? { adminMobile: input.adminMobile } : {}),
            },
            domains: {
              create: {
                hostname,
                isPrimary: true,
                verificationTokenHash,
              },
            },
            branding: { create: {
              browserTitle: input.name.trim(),
              primaryColor: input.primaryColor ?? undefined,
              secondaryColor: input.secondaryColor ?? undefined,
              accentColor: input.accentColor ?? undefined,
              backgroundColor: input.backgroundColor ?? undefined,
              headerColor: input.headerColor ?? undefined,
              sidebarColor: input.sidebarColor ?? undefined,
            } },
            roles: { create: [
              { code: 'SCHOOL_ADMIN', displayName: 'School Admin', isSystem: true },
              { code: 'FINANCE_CLERK', displayName: 'Finance Clerk', isSystem: true },
              { code: 'PARENT', displayName: 'Parent', isSystem: true },
              { code: 'TEACHER', displayName: 'Teacher', isSystem: true },
            ] },
            modules: {
              create: moduleCodes.map((moduleCode) => ({
                moduleCode,
                enabled: true,
              })),
            },
          },
        });

        const adminRole = await tx.schoolRole.findUniqueOrThrow({
          where: { schoolId_code: { schoolId, code: 'SCHOOL_ADMIN' } },
          select: { id: true },
        });
        const permissionRows = await tx.permission.findMany({
          where: { code: { in: SCHOOL_ADMIN_PERMISSIONS.map(({ code }) => code) } },
          select: { id: true },
        });
        await tx.rolePermission.createMany({
          data: permissionRows.map(({ id }) => ({ roleId: adminRole.id, permissionId: id })),
          skipDuplicates: true,
        });
        const financeRole = await tx.schoolRole.findUniqueOrThrow({
          where: { schoolId_code: { schoolId, code: 'FINANCE_CLERK' } },
          select: { id: true },
        });
        const financePermissionRows = await tx.permission.findMany({
          where: { code: { in: SCHOOL_FINANCE_PERMISSION_CODES } },
          select: { id: true },
        });
        await tx.rolePermission.createMany({
          data: financePermissionRows.map(({ id }) => ({ roleId: financeRole.id, permissionId: id })),
          skipDuplicates: true,
        });
        const parentRole = await tx.schoolRole.findUniqueOrThrow({ where: { schoolId_code: { schoolId, code: 'PARENT' } }, select: { id: true } });
        const parentPermissionRows = await tx.permission.findMany({ where: { code: { in: PARENT_PORTAL_PERMISSION_CODES } }, select: { id: true } });
        await tx.rolePermission.createMany({ data: parentPermissionRows.map(({ id }) => ({ roleId: parentRole.id, permissionId: id })), skipDuplicates: true });
        const teacherRole = await tx.schoolRole.findUniqueOrThrow({ where: { schoolId_code: { schoolId, code: 'TEACHER' } }, select: { id: true } });
        const teacherPermissionRows = await tx.permission.findMany({ where: { code: { in: TEACHER_PORTAL_PERMISSION_CODES } }, select: { id: true } });
        await tx.rolePermission.createMany({ data: teacherPermissionRows.map(({ id }) => ({ roleId: teacherRole.id, permissionId: id })), skipDuplicates: true });
        await tx.schoolMembership.create({
          data: {
            schoolId,
            platformUserId: adminUserId,
            roleId: adminRole.id,
            status: 'INVITED',
          },
        });
        await assignStandardMenus(tx, schoolId, actorUserId, moduleCodes);
        await tx.provisioningJob.create({
          data: { id: jobId, schoolId, idempotencyKey, requestFingerprint },
        });
        await tx.platformAuditLog.create({
          data: {
            actorUserId,
            schoolId,
            action: 'school.register',
            entityType: 'School',
            entityId: schoolId,
            metadata: { hostname, provisioningJobId: jobId, moduleCodes },
          },
        });
      }, { timeout: 30_000 });
    } catch (error) {
      if (this.isUniqueConstraintError(error)) {
        const replay = await this.prisma.provisioningJob.findUnique({
          where: { idempotencyKey }, select: { id: true, schoolId: true, status: true, requestFingerprint: true },
        });
        if (replay?.requestFingerprint === requestFingerprint) {
          return { schoolId: replay.schoolId, provisioningJobId: replay.id, status: replay.status };
        }
        throw new ConflictException({ code: 'SCHOOL_CONFLICT', message: 'The school slug, hostname, or administrator is already registered.' });
      }
      throw error;
    }

    return {
      schoolId,
      provisioningJobId: jobId,
      status: 'QUEUED' as const,
      domainVerification: {
        recordName: `_smart-school-verification.${hostname}`,
        recordType: 'TXT' as const,
        recordValue: `smart-school-verification=${verificationToken}`,
      },
    };
  }

  async verifyDomain(schoolId: string, domainId: string, actorUserId: string) {
    const domain = await this.prisma.schoolDomain.findFirst({
      where: { id: domainId, schoolId },
      select: { id: true, hostname: true, verificationTokenHash: true, verifiedAt: true },
    });
    if (!domain) throw new NotFoundException({ code: 'SCHOOL_DOMAIN_NOT_FOUND', message: 'School domain was not found.' });
    if (domain.verifiedAt) return { verified: true, hostname: domain.hostname };
    if (!domain.verificationTokenHash) throw new ConflictException({ code: 'DOMAIN_CHALLENGE_MISSING', message: 'A verification challenge must be issued.' });

    let records: string[][];
    try {
      records = await resolveTxt(`_smart-school-verification.${domain.hostname}`);
    } catch {
      throw new ConflictException({ code: 'DOMAIN_OWNERSHIP_NOT_PROVEN', message: 'The DNS verification record was not found.' });
    }
    const expectedHash = Buffer.from(domain.verificationTokenHash, 'hex');
    const isVerified = records
      .map((record) => record.join(''))
      .filter((value) => value.startsWith('smart-school-verification='))
      .some((value) => {
        const actualHash = Buffer.from(this.hash(value.slice('smart-school-verification='.length)), 'hex');
        return actualHash.length === expectedHash.length && timingSafeEqual(actualHash, expectedHash);
      });
    if (!isVerified) throw new ConflictException({ code: 'DOMAIN_OWNERSHIP_NOT_PROVEN', message: 'The DNS verification record did not match.' });

    await this.prisma.$transaction(async tx => {
      const updated = await tx.schoolDomain.updateMany({
        where: { id: domainId, schoolId, verifiedAt: null, verificationTokenHash: domain.verificationTokenHash },
        data: { verifiedAt: new Date(), verificationTokenHash: null },
      });
      if (!updated.count) throw new ConflictException('The verification challenge changed. Verify the latest DNS record.');
      await tx.platformAuditLog.create({
        data: {
          actorUserId,
          schoolId,
          action: 'school.domain.verify',
          entityType: 'SchoolDomain',
          entityId: domainId,
          metadata: { hostname: domain.hostname },
        },
      });
    });
    return { verified: true, hostname: domain.hostname };
  }

  async issueDomainChallenge(schoolId: string, actorUserId: string, domainId?: string) {
    const domain = await this.prisma.schoolDomain.findFirst({
      where: { schoolId, ...(domainId ? { id: domainId } : { isPrimary: true }) },
      select: { id: true, hostname: true, verifiedAt: true },
    });
    if (!domain) throw new NotFoundException({ code: 'SCHOOL_DOMAIN_NOT_FOUND', message: 'Primary school domain was not found.' });
    if (domain.verifiedAt) return { verified: true as const, hostname: domain.hostname };

    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction([
      this.prisma.schoolDomain.update({
        where: { id: domain.id, schoolId, verifiedAt: null },
        data: { verificationTokenHash: this.hash(token) },
      }),
      this.prisma.platformAuditLog.create({
        data: {
          actorUserId,
          schoolId,
          action: 'school.domain.challenge.issue',
          entityType: 'SchoolDomain',
          entityId: domain.id,
          metadata: { hostname: domain.hostname },
        },
      }),
    ]);
    return {
      verified: false as const,
      hostname: domain.hostname,
      recordName: `_smart-school-verification.${domain.hostname}`,
      recordType: 'TXT' as const,
      recordValue: `smart-school-verification=${token}`,
    };
  }

  normalizeHostname(input: string): string {
    const candidate = input.trim().replace(/\.$/, '').toLowerCase();
    const hostname = domainToASCII(candidate);
    const labelPattern = '[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?';
    if (
      /[/\\?#@:\s]/.test(candidate) ||
      !hostname ||
      hostname.length > 253 ||
      !new RegExp(`^(?:${labelPattern})(?:\\.(?:${labelPattern}))*$`).test(hostname)
    ) {
      throw new ConflictException({ code: 'INVALID_HOSTNAME', message: 'Enter a valid school hostname.' });
    }
    return hostname;
  }

  private hash(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}

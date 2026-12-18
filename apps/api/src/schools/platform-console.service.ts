import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as argon2 from 'argon2';
import type { Prisma } from '@smart-school/database-clients/platform';
import { PlatformPrismaService } from '../database/platform-prisma.service.js';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import { SchoolRegistrationService } from './school-registration.service.js';
import type { SchoolAdministratorDto, PlanCatalogDto, SchoolInformationDto, AuditQuery, ConfirmTransferDto, SettlementStatementDto, CreateOperatorDto, DirectoryQuery, SchoolsDirectoryQuery, MerchantDto, SchoolAccessDto, SubscriptionTermDto, TrialDefaultDto } from './dto/console.dto.js';

const PAGE = 25;
const operatorFields = { platformRole: true, id: true, email: true, firstName: true, lastName: true, isActive: true, lastLoginAt: true } as const;
const windowFor = ({ page }: DirectoryQuery) => ({ skip: (page - 1) * PAGE, take: PAGE });
const fold = (search: string) => ({ contains: search.trim(), mode: 'insensitive' as const });

@Injectable()
export class PlatformConsoleService {
  constructor(private readonly db: PlatformPrismaService, private readonly tenants: TenantDatabaseClientManager, private readonly schools: SchoolRegistrationService) {}

  async directory(q: SchoolsDirectoryQuery) {
    const term = fold(q.search);
    const where = {
      AND: [
        { OR: [{ name: term }, { slug: term }, { domains: { some: { hostname: term } } }] },
        ...(q.status ? [{ status: q.status as 'PROVISIONING' | 'ACTIVE' | 'SUSPENDED' | 'ARCHIVED' | 'FAILED' }] : []),
        ...(q.planId ? [{ subscription: { planId: q.planId } }] : []),
        ...(q.moduleCode ? [{ modules: { some: { moduleCode: q.moduleCode, enabled: true } } }] : []),
      ],
    };
    const [items, total, statusCounts, databases, plans, modules] = await this.db.$transaction([
      this.db.school.findMany({ skip: (q.page - 1) * 5, take: 5, where, orderBy: [{ name: 'asc' }, { id: 'asc' }], select: {
        id: true, name: true, slug: true, status: true,
        domains: { where: { isPrimary: true }, select: { hostname: true } },
        modules: { where: { enabled: true }, select: { moduleCode: true } },
        subscription: { select: { status: true, billingInterval: true, startsAt: true, endsAt: true, planId: true, plan: { select: { name: true } } } },
      } }),
      this.db.school.count({ where }),
      this.db.school.groupBy({ by: ['status'], _count: true }),
      this.db.school.count({ where: { status: { in: ['ACTIVE', 'SUSPENDED', 'ARCHIVED'] } } }),
      this.db.subscriptionPlan.findMany({ where: { isActive: true }, select: { id: true, name: true }, orderBy: { minimumStudentCount: 'asc' } }),
      this.db.platformModule.findMany({ select: { code: true, displayName: true }, orderBy: { displayName: 'asc' } }),
    ]);
    const rows = await Promise.all(items.map(async school => {
      let students: number | null = null;
      if (school.status === 'ACTIVE') {
        try {
          students = await this.tenants.withSchoolClient(school.id, db => db.student.count({ where: { status: 'ACTIVE' } }));
        } catch { students = null; }
      }
      return { ...school, databaseProvisioned: ['ACTIVE', 'SUSPENDED', 'ARCHIVED'].includes(school.status), students };
    }));
    const counts = Object.fromEntries(statusCounts.map(row => [row.status, row._count]));
    return { items: rows, total, pageSize: 5,
      summary: { total: Object.values(counts).reduce((sum, value) => sum + value, 0), active: counts.ACTIVE ?? 0,
        inactive: (counts.PROVISIONING ?? 0) + (counts.FAILED ?? 0) + (counts.ARCHIVED ?? 0), suspended: counts.SUSPENDED ?? 0, databases,
        plans, modules: modules.map(({ code, displayName }) => ({ code, name: displayName })) } };
  }

  async school(id: string) {
    const [school, catalog, plans] = await Promise.all([
      this.db.school.findUnique({ where: { id }, select: {
        id: true, name: true, slug: true, status: true, createdAt: true, updatedAt: true, onboardingProfile: true,
        memberships: { where: { role: { code: 'SCHOOL_ADMIN' }, status: 'ACTIVE' }, select: { platformUser: { select: { id: true, firstName: true, lastName: true, email: true, updatedAt: true } } } },
        domains: { orderBy: [{ isPrimary: 'desc' }, { hostname: 'asc' }], select: { id: true, hostname: true, isPrimary: true, verifiedAt: true } },
        modules: { select: { moduleCode: true, enabled: true } },
        merchantOnboarding: { select: { provider: true, stage: true, merchantRef: true } },
        provisioningJobs: { orderBy: { queuedAt: 'desc' }, take: 10, select: { id: true, status: true, attemptCount: true, errorCode: true, queuedAt: true } },
        subscription: { select: { status: true, updatedAt: true, endsAt: true, trialEndsAt: true, plan: { select: { name: true, trialDays: true } } } },
      } }),
      this.db.platformModule.findMany({ orderBy: { displayName: 'asc' } }),
      this.db.subscriptionPlan.findMany({ where: { isActive: true }, orderBy: { minimumStudentCount: 'asc' }, select: { name: true, code: true } }),
    ]);
    if (!school) throw new NotFoundException('School not found.');
    const enabled = new Set(school.modules.filter(m => m.enabled).map(m => m.moduleCode));
    return { ...school, plans, modules: catalog.map(m => ({ ...m, enabled: enabled.has(m.code) })) };
  }

  async updateAdministrator(schoolId: string, userId: string, actor: string, input: SchoolAdministratorDto) {
    try {
      return await this.db.$transaction(async tx => {
        const membership = await tx.schoolMembership.findFirst({ where: { schoolId, platformUserId: userId, role: { code: 'SCHOOL_ADMIN' }, status: 'ACTIVE' } });
        if (!membership) throw new NotFoundException('School administrator not found.');
        const { version, ...data } = input;
        const result = await tx.platformUser.updateMany({ where: { id: userId, updatedAt: new Date(version), platformRole: null, memberships: { every: { schoolId } } }, data });
        if (!result.count) throw new ConflictException('Account changed or is shared with another school. Refresh or manage the shared identity separately.');
        await tx.refreshToken.updateMany({ where: { platformUserId: userId, revokedAt: null }, data: { revokedAt: new Date() } });
        await this.audit(tx, actor, schoolId, 'school.administrator.update', 'PlatformUser', userId);
        return { saved: true };
      });
    } catch(error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') throw new ConflictException('Email already belongs to another account.');
      throw error;
    }
  }

  async updateInformation(id: string, actor: string, input: SchoolInformationDto) {
    return this.db.$transaction(async tx => {
      const school = await tx.school.findUnique({ where: { id }, select: { onboardingProfile: true } });
      if (!school) throw new NotFoundException('School not found.');
      const { name, version, ...profile } = input;
      const existing = school.onboardingProfile && typeof school.onboardingProfile === 'object' && !Array.isArray(school.onboardingProfile) ? school.onboardingProfile : {};
      const result = await tx.school.updateMany({ where: { id, updatedAt: new Date(version) }, data: { name, onboardingProfile: { ...existing, ...profile } } });
      if (!result.count) throw new ConflictException('School information changed. Refresh and try again.');
      await this.audit(tx, actor, id, 'school.information.update', 'School', id);
      return { saved: true };
    });
  }

  async setAccess(id: string, actorUserId: string, input: SchoolAccessDto) {
    return this.db.$transaction(async tx => {
      const result = await tx.school.updateMany({ where: { id, status: input.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' }, data: { status: input.status } });
      if (!result.count) throw new ConflictException('Refresh the school. Only active or suspended schools can change access.');
      if (input.status === 'SUSPENDED') await tx.refreshToken.updateMany({ where: { schoolId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit(tx, actorUserId, id, 'school.access.' + input.status, 'School', id);
      return { status: input.status };
    });
  }

  async setTerm(id: string, actor: string, input: SubscriptionTermDto) {
    const now = new Date();
    const until = new Date(input.endDate + 'T00:00:00.000Z');
    until.setUTCDate(until.getUTCDate() + 1);
    if (!Number.isFinite(+until) || until <= now) throw new BadRequestException('Choose a current or future last day of access (UTC).');
    return this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT id FROM "School" WHERE id = ${id}::uuid FOR UPDATE`;
      const subscription = await tx.schoolSubscription.findUnique({ where: { schoolId: id }, include: { school: { select: { status: true } }, plan: { select: { isActive: true } } } });
      if (!subscription || subscription.school.status !== 'ACTIVE' || !subscription.plan.isActive) throw new ConflictException('An active school and quoted plan are required.');
      const oldEnd = subscription.endsAt ?? subscription.trialEndsAt;
      if (input.status === 'TRIAL' && subscription.status !== 'PENDING_PAYMENT') throw new ConflictException('Only a pending quote can start a trial.');
      if (input.status === 'ACTIVE' && !['PENDING_PAYMENT', 'TRIAL', 'ACTIVE', 'EXPIRED', 'PAST_DUE'].includes(subscription.status)) throw new ConflictException('This subscription cannot be activated.');
      if (subscription.status === 'ACTIVE' && oldEnd && until <= oldEnd) throw new ConflictException('A renewal must extend the current term.');
      const result = await tx.schoolSubscription.updateMany({
        where: { id: subscription.id, status: subscription.status, updatedAt: new Date(input.version) },
        data: { status: input.status, startsAt: subscription.status === 'ACTIVE' ? subscription.startsAt : now, endsAt: until,
          trialEndsAt: input.status === 'TRIAL' ? until : null, nextRenewalAt: input.status === 'ACTIVE' ? until : null },
      });
      if (!result.count) throw new ConflictException('The quote changed. Refresh before confirming the term.');
      await this.audit(tx, actor, id, 'billing.term.' + input.status, 'SchoolSubscription', subscription.id, { until: until.toISOString(), previousStatus: subscription.status });
      return { status: input.status, endsAt: until };
    });
  }

  async merchant(id: string, actor: string, input: MerchantDto) {
    const fields = { provider: input.provider, stage: input.stage, merchantRef: input.merchantRef || null };
    return this.db.$transaction(async tx => {
      if (input.stage === 'VERIFIED') {
        await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${input.provider}), hashtext(${input.merchantRef ?? ''}))`;
        const linked = await tx.schoolMerchantOnboarding.count({ where: { schoolId: { not: id }, provider: input.provider, merchantRef: input.merchantRef, stage: 'VERIFIED' } });
        if (linked) throw new ConflictException('This provider merchant is already verified for another school.');
      }
      await tx.schoolMerchantOnboarding.upsert({ where: { schoolId: id }, create: { schoolId: id, ...fields }, update: fields });
      await this.audit(tx, actor, id, 'merchant.onboarding.update', 'School', id, { stage: input.stage, provider: input.provider });
      return { stage: input.stage };
    });
  }

  async addDomain(id: string, actor: string, host: string) {
    const hostname = this.schools.normalizeHostname(host);
    return this.db.$transaction(async tx => {
      const result = await tx.schoolDomain.createMany({ data: [{ schoolId: id, hostname }], skipDuplicates: true });
      if (!result.count) throw new ConflictException('This domain is already registered.');
      await this.audit(tx, actor, id, 'school.domain.add', 'School', id, { hostname });
      return { hostname };
    });
  }

  async retryJob(id: string, jobId: string, actor: string) {
    return this.db.$transaction(async tx => {
      const school = await tx.school.updateMany({ where: { id, status: { in: ['FAILED', 'PROVISIONING'] } }, data: { status: 'PROVISIONING' } });
      const job = await tx.provisioningJob.updateMany({ where: { id: jobId, schoolId: id, status: 'FAILED' },
        data: { status: 'QUEUED', queuedAt: new Date(), startedAt: null, finishedAt: null, heartbeatAt: null, errorCode: null, errorMessage: null } });
      if (!school.count || !job.count) throw new ConflictException('Only a failed provisioning job can be retried.');
      await this.audit(tx, actor, id, 'school.provisioning.retry', 'ProvisioningJob', jobId);
      return { status: 'QUEUED' };
    });
  }

  async users(q: DirectoryQuery, viewer: string) {
    const term = fold(q.search);
    const where = { platformRole: { not: null }, OR: [{ email: term }, { lastName: term }, { firstName: term }] };
    const [items, total] = await this.db.$transaction([
      this.db.platformUser.findMany({ where, ...windowFor(q), orderBy: { email: 'asc' }, select: operatorFields }),
      this.db.platformUser.count({ where }),
    ]);
    return { items, total, pageSize: PAGE, viewer };
  }

  async createOperator(actor: string, input: CreateOperatorDto) {
    const passwordHash = await argon2.hash(input.password, { type: argon2.argon2id });
    return this.db.$transaction(async tx => {
      const created = await tx.platformUser.createMany({ data: [{ email: input.email, firstName: input.firstName.trim(), lastName: input.lastName.trim(),
        passwordHash, platformRole: input.platformRole ?? 'SUPER_ADMIN' }], skipDuplicates: true });
      if (!created.count) throw new ConflictException('This email already belongs to an account.');
      const operator = await tx.platformUser.findUniqueOrThrow({ where: { email: input.email }, select: operatorFields });
      await this.audit(tx, actor, null, 'platform.user.create', 'PlatformUser', operator.id);
      return operator;
    });
  }

  async operatorRole(id: string, actor: string, platformRole: 'SUPER_ADMIN' | 'PLATFORM_SUPPORT' | 'PLATFORM_BILLING') {
    if (id === actor) throw new ForbiddenException('You cannot change your own role.');
    return this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(817350142)`;
      if (!await tx.platformUser.count({ where: { id: actor, platformRole: 'SUPER_ADMIN', isActive: true } })) throw new ForbiddenException();
      const changed = await tx.platformUser.updateMany({ where: { id, platformRole: { not: null }, memberships: { none: {} } }, data: { platformRole } });
      if (!changed.count) throw new ConflictException('Only dedicated platform operator roles can be changed.');
      await tx.refreshToken.updateMany({ where: { platformUserId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit(tx, actor, null, 'platform.user.role.update', 'PlatformUser', id, { platformRole });
      return { platformRole };
    });
  }

  async operatorAccess(id: string, actor: string, active: boolean) {
    if (id === actor) throw new ForbiddenException('You cannot change access to your own account here.');
    return this.db.$transaction(async tx => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(817350142)`;
      const allowed = await tx.platformUser.count({ where: { id: actor, platformRole: 'SUPER_ADMIN', isActive: true } });
      if (!allowed) throw new ForbiddenException();
      const result = await tx.platformUser.updateMany({ where: { id, platformRole: { not: null }, isActive: !active, memberships: { none: {} } }, data: { isActive: active } });
      if (!result.count) throw new ConflictException('Only a dedicated platform account with the opposite access state can be changed.');
      await tx.refreshToken.updateMany({ where: { platformUserId: id, revokedAt: null }, data: { revokedAt: new Date() } });
      await this.audit(tx, actor, null, active ? 'platform.user.enable' : 'platform.user.disable', 'PlatformUser', id);
      return { active };
    });
  }

  async events(q: AuditQuery) {
    const where = { schoolId: q.schoolId, action: fold(q.search) };
    const [items, total] = await this.db.$transaction([
      this.db.platformAuditLog.findMany({ where, ...windowFor(q), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true, createdAt: true, action: true, entityType: true, school: { select: { name: true } }, actor: { select: { email: true } } } }),
      this.db.platformAuditLog.count({ where }),
    ]);
    return { items, total, pageSize: PAGE };
  }

  async health(q: DirectoryQuery) {
    const where = { school: { name: fold(q.search) } };
    const [items, total, counts] = await this.db.$transaction([
      this.db.provisioningJob.findMany({ where, ...windowFor(q), orderBy: [{ queuedAt: 'desc' }, { id: 'asc' }],
        select: { id: true, schoolId: true, school: { select: { name: true } }, status: true, attemptCount: true, errorCode: true, queuedAt: true, heartbeatAt: true } }),
      this.db.provisioningJob.count({ where }),
      this.db.provisioningJob.groupBy({ by: ['status'], _count: true }),
    ]);
    return { items, total, pageSize: PAGE, counts: counts.map(({ status, _count }) => ({ status, _count })), database: 'Available', checkedAt: new Date() };
  }

  async settings() {
    const items = await this.db.subscriptionPlan.findMany({ orderBy: { minimumStudentCount: 'asc' }, select: {
      id: true, name: true, code: true, studentLimit: true, minimumStudentCount: true, monthlyPrice: true, halfYearlyPrice: true, annualPrice: true, trialDays: true, updatedAt: true, isActive: true,
    } });
    return { items, total: items.length, pageSize: items.length };
  }

  async saveCatalogPlan(id: string | null, actor: string, input: PlanCatalogDto) {
    if (input.minimumStudentCount > input.studentLimit) throw new BadRequestException('Minimum students cannot exceed the student limit.');
    if (id && !input.version) throw new BadRequestException('The current plan version is required.');
    const { version, ...data } = input;
    try {
      return await this.db.$transaction(async tx => {
        let planId = id;
        if (id) {
          const changed = await tx.subscriptionPlan.updateMany({ where: { id, code: input.code, updatedAt: new Date(version!) }, data });
          if (!changed.count) throw new ConflictException('Plan changed or unavailable. Reload before editing. Plan codes cannot be changed.');
        } else {
          planId = (await tx.subscriptionPlan.create({ data })).id;
        }
        await this.audit(tx, actor, null, id ? 'billing.plan.update' : 'billing.plan.create', 'SubscriptionPlan', planId!);
        return { id: planId };
      });
    } catch (error) {
      if (error && typeof error === 'object' && 'code' in error && error.code === 'P2002') throw new ConflictException('A plan with this code already exists.');
      throw error;
    }
  }

  async defaultTrial(id: string, actor: string, input: TrialDefaultDto) {
    return this.db.$transaction(async tx => {
      const changed = await tx.subscriptionPlan.updateMany({
        where: { id, updatedAt: new Date(input.version), isActive: true }, data: { trialDays: input.days },
      });
      if (!changed.count) throw new ConflictException('The plan changed. Refresh and review its current settings.');
      await this.audit(tx, actor, null, 'billing.plan.trial-default', 'SubscriptionPlan', id, { days: input.days });
      return { days: input.days };
    });
  }

  async recordStatement(schoolId: string, actor: string, input: SettlementStatementDto) {
    if (input.statementDate > new Date().toISOString().slice(0, 10) || !(Number(input.schoolAmount) + Number(input.platformFee) > 0))
      throw new BadRequestException('Provide a dated provider statement with a positive amount.');
    return this.db.$transaction(async tx => {
      const merchant = await tx.schoolMerchantOnboarding.findUnique({ where: { schoolId } });
      if (merchant?.stage !== 'VERIFIED' || !merchant.merchantRef) throw new ConflictException('Verify the merchant account before recording a statement.');
      const id = randomUUID();
      const inserted = await tx.providerSettlement.createMany({ data: [{ statementRef: input.statementRef, schoolAmount: input.schoolAmount, platformFee: input.platformFee, id, schoolId, merchantRef: merchant.merchantRef, provider: merchant.provider, statementDate: new Date(input.statementDate) }], skipDuplicates: true });
      if (!inserted.count) throw new ConflictException('This merchant statement has already been recorded.');
      await this.audit(tx, actor, schoolId, 'settlement.statement.record', 'ProviderSettlement', id);
      return { id };
    });
  }

  async confirmTransfer(id: string, actor: string, input: ConfirmTransferDto) {
    const settledAt = new Date(input.settledAt);
    if (settledAt > new Date()) throw new BadRequestException('The transfer date cannot be in the future.');
    return this.db.$transaction(async tx => {
      const result = await tx.providerSettlement.updateMany({ where: { id, settledAt: null, statementDate: { lte: settledAt } }, data: { settledAt, transferRef: input.transferRef } });
      if (!result.count) throw new ConflictException('Check the statement date and refresh its transfer status.');
      const { schoolId } = await tx.providerSettlement.findUniqueOrThrow({ where: { id }, select: { schoolId: true } });
      await this.audit(tx, actor, schoolId, 'settlement.transfer.confirm', 'ProviderSettlement', id);
      return { id, settledAt };
    });
  }

  async revenue(q: DirectoryQuery) {
    const [paid, byStatus, items, total, settled, pending, paidInvoices] = await this.db.$transaction([
      this.db.subscriptionReceipt.aggregate({ _sum: { amount: true }, _count: true }),
      this.db.schoolSubscription.groupBy({ by: ['status'], _count: true }),
      this.db.providerSettlement.findMany({ ...windowFor(q), orderBy: [{ statementDate: 'desc' }, { id: 'asc' }], include: { school: { select: { name: true } } } }),
      this.db.providerSettlement.count(),
      this.db.providerSettlement.aggregate({ where: { settledAt: { not: null } }, _sum: { platformFee: true } }),
      this.db.providerSettlement.aggregate({ where: { settledAt: null }, _sum: { schoolAmount: true }, _count: true }),
      this.db.subscriptionInvoice.count({where:{status:'PAID',currency:'INR'}}),
    ]);
    return { subscriptionReceipts: Number(paid._sum.amount ?? 0), receiptCount: paid._count, paidInvoices, byStatus: byStatus.map(({ status, _count }) => ({ status, _count })), items, total, pageSize: PAGE,
      currency: 'INR', gatewayConnected: false, platformFees: Number(settled._sum.platformFee ?? 0), pendingSettlements: Number(pending._sum.schoolAmount ?? 0), pendingCount: pending._count };
  }

  async payments(id: string, q: DirectoryQuery) {
    const ready = await this.db.school.count({ where: { id, status: 'ACTIVE' } });
    if (!ready) throw new ConflictException('The school database must be active to read its ledger.');
    return this.tenants.withSchoolClient(id, async db => {
      const [items, total, collected, refunded, refunds] = await db.$transaction([
        db.feePayment.findMany({ ...windowFor(q), orderBy: [{ receivedAt: 'desc' }, { id: 'asc' }],
          select: { id: true, receiptNumber: true, amount: true, refundedAmount: true, method: true, receivedAt: true } }),
        db.feePayment.count(), db.feePayment.aggregate({ _sum: { amount: true } }), db.feeRefund.aggregate({ _sum: { amount: true } }),
        db.feeRefund.findMany({ ...windowFor(q), orderBy: [{ refundedAt: 'desc' }, { id: 'asc' }], select: { id: true, refundNumber: true, amount: true, refundedAt: true } }),
      ]);
      const refundCount = await db.feeRefund.count();
      return { items, refunds, total: Math.max(total, refundCount), pageSize: PAGE, gross: Number(collected._sum.amount ?? 0), refunded: Number(refunded._sum.amount ?? 0) };
    });
  }

  private audit(tx: Prisma.TransactionClient, actorUserId: string, schoolId: string | null, action: string, entityType: string, entityId: string, metadata?: Prisma.InputJsonObject) {
    return tx.platformAuditLog.create({ data: { actorUserId, schoolId, action, entityType, entityId, metadata } });
  }
}

import { randomUUID } from 'node:crypto';
import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@smart-school/database-clients/school';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateFeeCategoryDto } from './dto/create-fee-category.dto.js';
import type { CreateFeeAdjustmentDto } from './dto/create-fee-adjustment.dto.js';
import type { CreateFeeStructureDto } from './dto/create-fee-structure.dto.js';
import type { FeeInvoiceQueryDto } from './dto/fee-invoice-query.dto.js';
import type { GenerateFeeInvoicesDto } from './dto/generate-fee-invoices.dto.js';
import type { RecordFeePaymentDto } from './dto/record-fee-payment.dto.js';
import type { RecordFeeRefundDto } from './dto/record-fee-refund.dto.js';

const INVOICE_DETAIL_INCLUDE = {
  student: {
    select: {
      id: true,
      admissionNumber: true,
      firstName: true,
      middleName: true,
      lastName: true,
    },
  },
  academicYear: { select: { id: true, name: true } },
  items: { orderBy: { createdAt: 'asc' as const } },
  payments: {
    include: { refunds: { orderBy: { refundedAt: 'desc' as const } } },
    orderBy: { receivedAt: 'desc' as const },
  },
  adjustments: { orderBy: { createdAt: 'desc' as const } },
} satisfies Prisma.FeeInvoiceInclude;

interface ExistingPaymentRequest {
  invoiceId: string;
  amount: { toNumber(): number } | number;
  method: string;
  referenceNumber: string | null;
  note: string | null;
}

export function assertMatchingFeePaymentRetry(
  previous: ExistingPaymentRequest,
  invoiceId: string,
  input: RecordFeePaymentDto,
): void {
  if (previous.invoiceId !== invoiceId) {
    throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'This request key was already used for a different invoice.' });
  }
  const previousAmount = typeof previous.amount === 'number' ? previous.amount : previous.amount.toNumber();
  const expectedReference = input.referenceNumber?.trim() || null;
  const expectedNote = input.note?.trim() || null;
  if (
    Math.round(previousAmount * 100) !== Math.round(input.amount * 100)
    || previous.method !== input.method
    || previous.referenceNumber !== expectedReference
    || previous.note !== expectedNote
  ) {
    throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'This request key was already used with different payment details.' });
  }
}

@Injectable()
export class FeesService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async overview(schoolId: string, academicYearId?: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const years = await client.academicYear.findMany({ orderBy: [{ isCurrent: 'desc' }, { startDate: 'desc' }] });
      const yearId = academicYearId ?? years.find(({ isCurrent }) => isCurrent)?.id ?? years[0]?.id;
      const [classes, categories, structures, totals, overdue] = await Promise.all([
        client.schoolClass.findMany({ include: { sections: { orderBy: { name: 'asc' } } }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
        client.feeCategory.findMany({ where: { isActive: true }, orderBy: { name: 'asc' } }),
        yearId ? client.feeStructure.findMany({
          where: { academicYearId: yearId },
          include: {
            category: { select: { id: true, code: true, name: true } },
            academicYear: { select: { id: true, name: true } },
            section: { select: { id: true, name: true, schoolClass: { select: { name: true } } } },
            installments: { orderBy: { installmentNumber: 'asc' } },
          },
          orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
        }) : Promise.resolve([]),
        yearId ? client.feeInvoice.aggregate({
          where: { academicYearId: yearId, status: { not: 'CANCELLED' } },
          _count: { _all: true },
          _sum: { totalAmount: true, paidAmount: true },
        }) : Promise.resolve(null),
        yearId ? client.feeInvoice.aggregate({
          where: { academicYearId: yearId, status: { in: ['ISSUED', 'PARTIALLY_PAID'] }, dueDate: { lt: this.todayDate() } },
          _sum: { totalAmount: true, paidAmount: true },
          _count: { _all: true },
        }) : Promise.resolve(null),
      ]);
      const billed = this.moneyNumber(totals?._sum.totalAmount);
      const collected = this.moneyNumber(totals?._sum.paidAmount);
      const overdueBilled = this.moneyNumber(overdue?._sum.totalAmount);
      const overdueCollected = this.moneyNumber(overdue?._sum.paidAmount);
      return {
        academicYears: years,
        academicYearId: yearId ?? null,
        classes,
        categories,
        structures: structures.map((structure) => this.structureDto(structure)),
        summary: {
          invoices: totals?._count._all ?? 0,
          billed,
          collected,
          outstanding: Math.max(0, billed - collected),
          overdueInvoices: overdue?._count._all ?? 0,
          overdue: Math.max(0, overdueBilled - overdueCollected),
        },
        collectionMode: 'MANUAL_RECORDING_ONLY',
        onlinePaymentsAvailable: false,
        convenienceFeeStatus: 'NOT_FINALIZED_OR_APPROVED',
      };
    });
  }

  async createCategory(schoolId: string, actorUserId: string, input: CreateFeeCategoryDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      try {
        return await client.$transaction(async (tx) => {
          const category = await tx.feeCategory.create({
            data: {
              code: input.code.trim().toUpperCase(),
              name: input.name.trim(),
              description: input.description?.trim() || null,
            },
          });
          await tx.schoolAuditLog.create({
            data: { actorUserId, action: 'fees.category.create', entityType: 'FeeCategory', entityId: category.id, metadata: { code: category.code, name: category.name } },
          });
          return category;
        });
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'FEE_CATEGORY_CONFLICT', message: 'A fee category with this code already exists.' });
        throw error;
      }
    });
  }

  async createStructure(schoolId: string, actorUserId: string, input: CreateFeeStructureDto) {
    const normalizedName = input.name.trim();
    if (!normalizedName) throw new BadRequestException({ code: 'INVALID_FEE_NAME', message: 'Enter a name for this fee structure.' });
    const installments = [...input.installments].sort((left, right) => left.installmentNumber - right.installmentNumber);
    if (installments.some((item, index) => item.installmentNumber !== index + 1)) {
      throw new BadRequestException({ code: 'INVALID_INSTALLMENT_SEQUENCE', message: 'Installment numbers must start at 1 and continue without gaps.' });
    }
    const amounts = installments.map(({ amount }) => this.cents(amount));
    if (amounts.reduce((total, amount) => total + amount, 0) !== this.cents(input.totalAmount)) {
      throw new BadRequestException({ code: 'FEE_INSTALLMENT_TOTAL_MISMATCH', message: 'Installment amounts must add up exactly to the fee total.' });
    }
    const dueDates = installments.map(({ dueDate }) => this.parseDate(dueDate, 'dueDate'));
    if (dueDates.some((date, index) => index > 0 && date < dueDates[index - 1])) {
      throw new BadRequestException({ code: 'INVALID_INSTALLMENT_DATES', message: 'Installment due dates must be in chronological order.' });
    }

    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [year, category, section] = await Promise.all([
        client.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true, name: true } }),
        client.feeCategory.findFirst({ where: { id: input.categoryId, isActive: true }, select: { id: true, name: true } }),
        input.sectionId ? client.section.findUnique({ where: { id: input.sectionId }, select: { id: true } }) : Promise.resolve(true),
      ]);
      if (!year) throw new NotFoundException({ code: 'ACADEMIC_YEAR_NOT_FOUND', message: 'Select an academic year belonging to this school.' });
      if (!category) throw new NotFoundException({ code: 'FEE_CATEGORY_NOT_FOUND', message: 'Select an active fee category.' });
      if (!section) throw new NotFoundException({ code: 'SECTION_NOT_FOUND', message: 'Select a class section belonging to this school.' });
      try {
        return await client.$transaction(async (tx) => {
          const scopeKey = `fee-structure:${year.id}:${category.id}:${normalizedName.toLocaleLowerCase('en-US')}`;
          await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${scopeKey}))`;
          const matchingStructures = await tx.feeStructure.findMany({
            where: {
              academicYearId: year.id,
              categoryId: category.id,
              name: { equals: normalizedName, mode: 'insensitive' },
              isActive: true,
            },
            select: { id: true, sectionId: true },
          });
          const overlappingStructure = matchingStructures.some(({ sectionId }) =>
            input.sectionId == null || sectionId == null || sectionId === input.sectionId,
          );
          if (overlappingStructure) {
            throw new ConflictException({ code: 'FEE_STRUCTURE_CONFLICT', message: 'An active fee structure with this category, name, year, and section already exists.' });
          }
          const structure = await tx.feeStructure.create({
            data: {
              academicYearId: year.id,
              categoryId: category.id,
              sectionId: input.sectionId ?? null,
              name: normalizedName,
              totalAmount: input.totalAmount.toFixed(2),
              installments: {
                create: installments.map((installment, index) => ({
                  installmentNumber: index + 1,
                  label: installment.label.trim(),
                  amount: installment.amount.toFixed(2),
                  dueDate: dueDates[index],
                })),
              },
            },
            select: { id: true, name: true, totalAmount: true, academicYearId: true, categoryId: true, sectionId: true },
          });
          await tx.schoolAuditLog.create({
            data: {
              actorUserId,
              action: 'fees.structure.create',
              entityType: 'FeeStructure',
              entityId: structure.id,
              metadata: { academicYearId: year.id, categoryId: category.id, sectionId: input.sectionId ?? null, totalAmount: input.totalAmount, installments: installments.length },
            },
          });
          return { ...structure, totalAmount: this.moneyNumber(structure.totalAmount) };
        });
      } catch (error) {
        if (this.isUniqueConstraintError(error)) throw new ConflictException({ code: 'FEE_STRUCTURE_CONFLICT', message: 'A matching fee structure already exists for this school year and section.' });
        throw error;
      }
    });
  }

  async generateInvoices(schoolId: string, actorUserId: string, input: GenerateFeeInvoicesDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      return client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Section" WHERE "id" = ${input.sectionId} FOR UPDATE`;
        const [year, section, enrollments, structures] = await Promise.all([
          tx.academicYear.findUnique({ where: { id: input.academicYearId }, select: { id: true, name: true } }),
          tx.section.findUnique({ where: { id: input.sectionId }, select: { id: true, name: true, schoolClass: { select: { name: true } } } }),
          tx.studentEnrollment.findMany({
            where: {
              academicYearId: input.academicYearId,
              sectionId: input.sectionId,
              status: 'ACTIVE',
              student: { status: 'ACTIVE' },
            },
            select: { student: { select: { id: true, admissionNumber: true } } },
            orderBy: { student: { admissionNumber: 'asc' } },
            take: 501,
          }),
          tx.feeStructure.findMany({
            where: {
              academicYearId: input.academicYearId,
              isActive: true,
              category: { isActive: true },
              OR: [{ sectionId: null }, { sectionId: input.sectionId }],
              installments: { some: { installmentNumber: input.installmentNumber } },
            },
            include: {
              category: { select: { name: true } },
              installments: { where: { installmentNumber: input.installmentNumber }, take: 1 },
            },
            orderBy: [{ category: { name: 'asc' } }, { name: 'asc' }],
          }),
        ]);
        if (!year || !section) throw new NotFoundException({ code: 'FEE_INVOICE_SCOPE_NOT_FOUND', message: 'Select a valid academic year and class section.' });
        if (!enrollments.length) throw new BadRequestException({ code: 'EMPTY_FEE_ROSTER', message: 'There are no active students enrolled in the selected section and academic year.' });
        if (enrollments.length > 500) throw new BadRequestException({ code: 'FEE_ROSTER_TOO_LARGE', message: 'Generate invoices one section at a time; this section exceeds the 500-student limit.' });
        if (!structures.length) throw new BadRequestException({ code: 'NO_FEES_FOR_INSTALLMENT', message: 'No active fee schedules contain this installment for the selected academic year and section.' });

        const scheduleKeys = new Set<string>();
        for (const structure of structures) {
          const key = `${structure.categoryId}:${structure.name.trim().toLocaleLowerCase('en-US')}`;
          if (scheduleKeys.has(key)) {
            throw new ConflictException({
              code: 'DUPLICATE_FEE_SCHEDULES',
              message: 'Duplicate active fee schedules match this section and installment. Deactivate duplicates before issuing invoices.',
            });
          }
          scheduleKeys.add(key);
        }

        const studentIds = enrollments.map(({ student }) => student.id);
        const existing = await tx.feeInvoice.findMany({
          where: { studentId: { in: studentIds }, academicYearId: year.id, installmentNumber: input.installmentNumber },
          select: { studentId: true },
        });
        const alreadyInvoiced = new Set(existing.map(({ studentId }) => studentId));
        const applicableStudents = enrollments.filter(({ student }) => !alreadyInvoiced.has(student.id));
        const labelSet = new Set(structures.flatMap(({ installments }) => installments.map(({ label }) => label)));
        const installmentLabel = labelSet.size === 1 ? [...labelSet][0] : `Installment ${input.installmentNumber}`;
        let created = 0;

        for (const { student } of applicableStudents) {
          const billItems = structures.map((structure) => ({
            structure,
            installment: structure.installments[0],
          })).filter(({ installment }) => installment !== undefined);
          if (!billItems.length) continue;
          const itemCents = billItems.map(({ installment }) => this.cents(this.moneyNumber(installment.amount)));
          const totalCents = itemCents.reduce((total, amount) => total + amount, 0);
          const dueDate = billItems.map(({ installment }) => installment.dueDate).sort((left, right) => left.getTime() - right.getTime())[0];
          await tx.feeInvoice.create({
            data: {
              invoiceNumber: this.reference('INV'),
              studentId: student.id,
              academicYearId: year.id,
              installmentNumber: input.installmentNumber,
              installmentLabel,
              dueDate,
              totalAmount: this.decimalString(totalCents),
              status: 'ISSUED',
              items: {
                create: billItems.map(({ structure, installment }) => ({
                  feeStructureId: structure.id,
                  categoryName: structure.category.name,
                  feeName: structure.name,
                  amount: installment.amount,
                })),
              },
            },
          });
          created += 1;
        }

        await tx.schoolAuditLog.create({
          data: {
            actorUserId,
            action: 'fees.invoices.generate',
            entityType: 'FeeInvoice',
            metadata: { academicYearId: year.id, sectionId: section.id, installmentNumber: input.installmentNumber, invoicesCreated: created, alreadyInvoiced: alreadyInvoiced.size },
          },
        });
        return { academicYear: year.name, section: `${section.schoolClass.name} · ${section.name}`, installmentNumber: input.installmentNumber, invoicesCreated: created, alreadyInvoiced: alreadyInvoiced.size };
      }, { timeout: 30_000 });
    });
  }

  async adjustInvoice(
    schoolId: string,
    actorUserId: string,
    invoiceId: string,
    idempotencyKey: string,
    input: CreateFeeAdjustmentDto,
  ) {
    this.validateIdempotencyKey(idempotencyKey);
    const reason = input.reason.trim();
    if (reason.length < 3) throw new BadRequestException({ code: 'ADJUSTMENT_REASON_REQUIRED', message: 'Enter a reason for the invoice adjustment.' });
    const amountCents = this.cents(input.amount) * (input.direction === 'CREDIT' ? -1 : 1);

    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`fee-adjustment:${idempotencyKey}`}))`;
      const previous = await tx.feeInvoiceAdjustment.findUnique({ where: { idempotencyKey }, include: { invoice: true } });
      if (previous) {
        if (previous.invoiceId !== invoiceId) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'This request key was already used for a different invoice.' });
        if (this.cents(this.moneyNumber(previous.amount)) !== amountCents || previous.reason !== reason) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'This request key was already used with different adjustment details.' });
        }
        return {
          id: previous.id,
          invoiceId,
          amount: this.moneyNumber(previous.amount),
          reason: previous.reason,
          totalAmount: this.moneyNumber(previous.invoice.totalAmount),
          duplicate: true,
        };
      }

      await tx.$queryRaw`SELECT "id" FROM "FeeInvoice" WHERE "id" = ${invoiceId} FOR UPDATE`;
      const invoice = await tx.feeInvoice.findUnique({ where: { id: invoiceId } });
      if(invoice?.billingMonth) throw new ConflictException('Use monthly collection for this invoice');
      if (!invoice) throw new NotFoundException({ code: 'FEE_INVOICE_NOT_FOUND', message: 'The fee invoice was not found.' });
      if (invoice.status === 'CANCELLED') throw new ConflictException({ code: 'FEE_INVOICE_CANCELLED', message: 'A cancelled invoice cannot be adjusted.' });

      const totalCents = this.cents(this.moneyNumber(invoice.totalAmount)) + amountCents;
      const paidCents = this.cents(this.moneyNumber(invoice.paidAmount));
      if (totalCents <= 0) throw new BadRequestException({ code: 'INVALID_INVOICE_TOTAL', message: 'An adjustment cannot reduce the invoice total to zero or below.' });
      if (totalCents < paidCents) {
        throw new ConflictException({ code: 'ADJUSTMENT_BELOW_PAID_AMOUNT', message: 'A credit cannot reduce the invoice below the amount already paid. Record an approved refund separately.' });
      }

      const adjustment = await tx.feeInvoiceAdjustment.create({
        data: {
          invoiceId,
          amount: this.decimalString(amountCents),
          reason,
          idempotencyKey,
          recordedBy: actorUserId,
        },
      });
      const status = paidCents === totalCents ? 'PAID' : paidCents > 0 ? 'PARTIALLY_PAID' : 'ISSUED';
      await tx.feeInvoice.update({ where: { id: invoiceId }, data: { totalAmount: this.decimalString(totalCents), status } });
      await tx.schoolAuditLog.create({
        data: {
          actorUserId,
          action: 'fees.invoice.adjust',
          entityType: 'FeeInvoiceAdjustment',
          entityId: adjustment.id,
          metadata: { invoiceId, amount: this.decimalString(amountCents), reason },
        },
      });
      return { id: adjustment.id, invoiceId, amount: this.moneyNumber(adjustment.amount), reason, totalAmount: totalCents / 100, duplicate: false };
    }));
  }

  async deactivateStructure(schoolId: string, actorUserId: string, structureId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const structure = await client.feeStructure.findUnique({ where: { id: structureId }, select: { id: true, name: true, isActive: true } });
      if (!structure) throw new NotFoundException({ code: 'FEE_STRUCTURE_NOT_FOUND', message: 'The fee structure was not found.' });
      if (!structure.isActive) return { id: structure.id, isActive: false, alreadyInactive: true };
      await client.$transaction(async (tx) => {
        await tx.feeStructure.update({ where: { id: structure.id }, data: { isActive: false } });
        await tx.schoolAuditLog.create({
          data: { actorUserId, action: 'fees.structure.deactivate', entityType: 'FeeStructure', entityId: structure.id, metadata: { name: structure.name, issuedInvoicesRemainUnchanged: true } },
        });
      });
      return { id: structure.id, isActive: false, alreadyInactive: false };
    });
  }

  async listInvoices(schoolId: string, query: FeeInvoiceQueryDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const where: Prisma.FeeInvoiceWhereInput = {
        ...(query.academicYearId ? { academicYearId: query.academicYearId } : {}),
        ...(query.sectionId ? { student: { enrollments: { some: { academicYearId: query.academicYearId, sectionId: query.sectionId, status: 'ACTIVE' } } } } : {}),
        ...(query.status === 'OVERDUE'
          ? { status: { in: ['ISSUED', 'PARTIALLY_PAID'] }, dueDate: { lt: this.todayDate() } }
          : query.status === 'PENDING'
            ? { status: { in: ['ISSUED', 'PARTIALLY_PAID'] } }
            : query.status ? { status: query.status } : {}),
        ...(query.search?.trim() ? {
          OR: [
            { invoiceNumber: { contains: query.search.trim(), mode: 'insensitive' } },
            { student: { admissionNumber: { contains: query.search.trim(), mode: 'insensitive' } } },
            { student: { firstName: { contains: query.search.trim(), mode: 'insensitive' } } },
            { student: { lastName: { contains: query.search.trim(), mode: 'insensitive' } } },
          ],
        } : {}),
      };
      const [total, rows] = await Promise.all([
        client.feeInvoice.count({ where }),
        client.feeInvoice.findMany({
          where,
          include: {
            student: { select: { id: true, admissionNumber: true, firstName: true, middleName: true, lastName: true } },
            academicYear: { select: { id: true, name: true } },
            items: { select: { categoryName: true, feeName: true, amount: true } },
          },
          orderBy: [{ dueDate: 'asc' }, { issuedAt: 'desc' }],
          skip: (query.page - 1) * query.pageSize,
          take: query.pageSize,
        }),
      ]);
      const today = this.today();
      return {
        items: rows.map((invoice) => this.invoiceSummaryDto(invoice, today)),
        page: query.page,
        pageSize: query.pageSize,
        total,
        totalPages: Math.ceil(total / query.pageSize),
      };
    });
  }

  async pendingReport(schoolId: string, query: FeeInvoiceQueryDto) {
    const { academicYearId, sectionId, search, page, pageSize } = query;
    return this.listInvoices(schoolId, { academicYearId, sectionId, search, page, pageSize, status: 'PENDING' });
  }

  async invoiceDetail(schoolId: string, invoiceId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const invoice = await client.feeInvoice.findUnique({ where: { id: invoiceId }, include: INVOICE_DETAIL_INCLUDE });
      if (!invoice) throw new NotFoundException({ code: 'FEE_INVOICE_NOT_FOUND', message: 'The fee invoice was not found.' });
      return this.invoiceDetailDto(invoice);
    });
  }

  async recordPayment(schoolId: string, actorUserId: string, invoiceId: string, idempotencyKey: string, input: RecordFeePaymentDto) {
    this.validateIdempotencyKey(idempotencyKey);
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`fee-payment:${idempotencyKey}`}))`;
      const previous = await tx.feePayment.findUnique({ where: { idempotencyKey }, include: { invoice: true } });
      if (previous) {
        assertMatchingFeePaymentRetry(previous, invoiceId, input);
        return { ...this.paymentDto(previous), outstanding: this.moneyNumber(previous.invoice.totalAmount) - this.moneyNumber(previous.invoice.paidAmount), duplicate: true };
      }

      await tx.$queryRaw`SELECT "id" FROM "FeeInvoice" WHERE "id" = ${invoiceId} FOR UPDATE`;
      const racedRequest = await tx.feePayment.findUnique({ where: { idempotencyKey }, include: { invoice: true } });
      if (racedRequest) {
        assertMatchingFeePaymentRetry(racedRequest, invoiceId, input);
        return { ...this.paymentDto(racedRequest), outstanding: this.moneyNumber(racedRequest.invoice.totalAmount) - this.moneyNumber(racedRequest.invoice.paidAmount), duplicate: true };
      }
      const invoice = await tx.feeInvoice.findUnique({ where: { id: invoiceId } });
      if(invoice?.billingMonth) throw new ConflictException('Use monthly collection for this invoice');
      if (!invoice) throw new NotFoundException({ code: 'FEE_INVOICE_NOT_FOUND', message: 'The fee invoice was not found.' });
      if (invoice.status === 'CANCELLED') throw new ConflictException({ code: 'FEE_INVOICE_CANCELLED', message: 'A cancelled invoice cannot receive a payment.' });
      const outstanding = this.moneyNumber(invoice.totalAmount) - this.moneyNumber(invoice.paidAmount);
      if (input.amount > outstanding + 0.001) throw new BadRequestException({ code: 'PAYMENT_EXCEEDS_BALANCE', message: 'The recorded payment cannot exceed the invoice balance.' });

      const payment = await tx.feePayment.create({
        data: {
          invoiceId,
          receiptNumber: this.reference('RCT'),
          idempotencyKey,
          amount: input.amount.toFixed(2),
          method: input.method,
          referenceNumber: input.referenceNumber?.trim() || null,
          note: input.note?.trim() || null,
          receivedBy: actorUserId,
        },
      });
      const nextPaid = this.cents(this.moneyNumber(invoice.paidAmount)) + this.cents(input.amount);
      await tx.feeInvoice.update({
        where: { id: invoice.id },
        data: { paidAmount: this.decimalString(nextPaid), status: nextPaid === this.cents(this.moneyNumber(invoice.totalAmount)) ? 'PAID' : 'PARTIALLY_PAID' },
      });
      await tx.schoolAuditLog.create({
        data: { actorUserId, action: 'fees.payment.record', entityType: 'FeePayment', entityId: payment.id, metadata: { invoiceId, receiptNumber: payment.receiptNumber, amount: input.amount, method: input.method } },
      });
      return { ...this.paymentDto(payment), outstanding: Math.max(0, outstanding - input.amount), duplicate: false };
    }));
  }

  async requestRefund(schoolId: string, actorUserId: string, paymentId: string, idempotencyKey: string, input: RecordFeeRefundDto) {
    this.validateIdempotencyKey(idempotencyKey);
    const reason = input.reason.trim();
    if (reason.length < 3) throw new BadRequestException({ code: 'REFUND_REASON_REQUIRED', message: 'Enter a clear reason for the refund request.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS locked FROM pg_advisory_xact_lock(hashtext(${`fee-refund-request:${idempotencyKey}`}))`;
      const previous = await tx.feeRefundRequest.findUnique({ where: { idempotencyKey } });
      if (previous) {
        if (previous.paymentId !== paymentId) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'This request key was already used for a different payment.' });
        if (this.cents(this.moneyNumber(previous.amount)) !== this.cents(input.amount) || previous.reason !== reason) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'This request key was already used with different refund details.' });
        }
        return { ...this.refundRequestDto(previous), duplicate: true };
      }
      const paymentScope = await tx.feePayment.findUnique({ where: { id: paymentId }, select: { invoiceId: true,collectionId:true } });
      if(paymentScope?.collectionId)throw new ConflictException('Consolidated payments cannot be refunded in part here');
      if (!paymentScope) throw new NotFoundException({ code: 'FEE_PAYMENT_NOT_FOUND', message: 'The fee payment was not found.' });
      await tx.$queryRaw`SELECT "id" FROM "FeeInvoice" WHERE "id" = ${paymentScope.invoiceId} FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "FeePayment" WHERE "id" = ${paymentId} FOR UPDATE`;
      const racedRequest = await tx.feeRefundRequest.findUnique({ where: { idempotencyKey } });
      if (racedRequest) {
        if (racedRequest.paymentId !== paymentId) throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'This request key was already used for a different payment.' });
        if (this.cents(this.moneyNumber(racedRequest.amount)) !== this.cents(input.amount) || racedRequest.reason !== reason) {
          throw new ConflictException({ code: 'IDEMPOTENCY_KEY_REUSED', message: 'This request key was already used with different refund details.' });
        }
        return { ...this.refundRequestDto(racedRequest), duplicate: true };
      }
      const payment = await tx.feePayment.findUnique({ where: { id: paymentId } });
      if (!payment) throw new NotFoundException({ code: 'FEE_PAYMENT_NOT_FOUND', message: 'The fee payment was not found.' });
      if(payment.collectionId)throw new ConflictException('A consolidated collection cannot be refunded as a single allocation');const refundable = this.moneyNumber(payment.amount) - this.moneyNumber(payment.refundedAmount);
      if (input.amount > refundable + 0.001) throw new BadRequestException({ code: 'REFUND_EXCEEDS_PAYMENT', message: 'A refund cannot exceed the remaining unrefunded payment amount.' });
      const request = await tx.feeRefundRequest.create({
        data: {
          paymentId,
          idempotencyKey,
          amount: input.amount.toFixed(2),
          reason,
          referenceNumber: input.referenceNumber?.trim() || null,
          requestedBy: actorUserId,
        },
      });
      await tx.schoolAuditLog.create({
        data: { actorUserId, action: 'fees.refund.request', entityType: 'FeeRefundRequest', entityId: request.id, metadata: { paymentId, amount: input.amount, reason } },
      });
      return { ...this.refundRequestDto(request), duplicate: false };
    }));
  }

  async listRefundRequests(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const requests = await client.feeRefundRequest.findMany({
        where: { status: 'PENDING' },
        include: {
          payment: { select: { id: true, amount: true, refundedAmount: true, invoice: { select: { invoiceNumber: true, student: { select: { admissionNumber: true, firstName: true, lastName: true } } } } } },
        },
        orderBy: { createdAt: 'asc' },
      });
      return requests.map((request) => ({
        ...this.refundRequestDto(request),
        payment: {
          ...request.payment,
          amount: this.moneyNumber(request.payment.amount),
          refundedAmount: this.moneyNumber(request.payment.refundedAmount),
        },
      }));
    });
  }

  async reviewRefundRequest(
    schoolId: string,
    actorUserId: string,
    requestId: string,
    decision: 'APPROVED' | 'REJECTED',
    reviewNote: string,
  ) {
    const cleanNote = reviewNote.trim();
    if (cleanNote.length < 3) throw new BadRequestException({ code: 'REVIEW_REASON_REQUIRED', message: 'Enter a reason for this refund decision.' });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "FeeRefundRequest" WHERE "id" = ${requestId} FOR UPDATE`;
      const request = await tx.feeRefundRequest.findUnique({ where: { id: requestId }, include: { approvedRefund: true } });
      if (!request) throw new NotFoundException({ code: 'REFUND_REQUEST_NOT_FOUND', message: 'The refund request was not found.' });
      if (request.requestedBy === actorUserId) throw new ConflictException({ code: 'REFUND_SELF_APPROVAL', message: 'A refund request must be reviewed by a different school member.' });
      if (request.status !== 'PENDING') {
        if (request.status === decision) return { ...this.refundRequestDto(request), refund: request.approvedRefund ? this.refundDto(request.approvedRefund) : null, duplicate: true };
        throw new ConflictException({ code: 'REFUND_REQUEST_ALREADY_REVIEWED', message: 'This refund request has already been reviewed.' });
      }

      let refund: { id: string; paymentId: string; refundNumber: string; amount: Prisma.Decimal; reason: string; referenceNumber: string | null; refundedAt: Date } | null = null;
      if (decision === 'APPROVED') {
        const paymentScope = await tx.feePayment.findUnique({ where: { id: request.paymentId }, select: { invoiceId: true } });
        if (!paymentScope) throw new NotFoundException({ code: 'FEE_PAYMENT_NOT_FOUND', message: 'The fee payment was not found.' });
        await tx.$queryRaw`SELECT "id" FROM "FeeInvoice" WHERE "id" = ${paymentScope.invoiceId} FOR UPDATE`;
        await tx.$queryRaw`SELECT "id" FROM "FeePayment" WHERE "id" = ${request.paymentId} FOR UPDATE`;
        const [payment, invoice] = await Promise.all([
          tx.feePayment.findUnique({ where: { id: request.paymentId } }),
          tx.feeInvoice.findUnique({ where: { id: paymentScope.invoiceId } }),
        ]);
        if (!payment || !invoice) throw new NotFoundException({ code: 'REFUND_SCOPE_NOT_FOUND', message: 'The payment or invoice was not found.' });
        const refundable = this.moneyNumber(payment.amount) - this.moneyNumber(payment.refundedAmount);
        if (this.moneyNumber(request.amount) > refundable + 0.001) {
          throw new ConflictException({ code: 'REFUND_EXCEEDS_PAYMENT', message: 'The remaining payment balance is too low to approve this refund.' });
        }

        refund = await tx.feeRefund.create({
          data: {
            paymentId: payment.id,
            requestId: request.id,
            refundNumber: this.reference('REF'),
            idempotencyKey: request.idempotencyKey,
            amount: request.amount,
            reason: request.reason,
            referenceNumber: request.referenceNumber,
            recordedBy: actorUserId,
          },
        });
        const nextRefunded = this.cents(this.moneyNumber(payment.refundedAmount)) + this.cents(this.moneyNumber(request.amount));
        const nextPaid = this.cents(this.moneyNumber(invoice.paidAmount)) - this.cents(this.moneyNumber(request.amount));
        await tx.feePayment.update({
          where: { id: payment.id },
          data: { refundedAmount: this.decimalString(nextRefunded), status: nextRefunded === this.cents(this.moneyNumber(payment.amount)) ? 'REFUNDED' : 'PARTIALLY_REFUNDED' },
        });
        await tx.feeInvoice.update({
          where: { id: invoice.id },
          data: {
            paidAmount: this.decimalString(nextPaid),
            status: nextPaid === 0 ? 'ISSUED' : nextPaid >= this.cents(this.moneyNumber(invoice.totalAmount)) ? 'PAID' : 'PARTIALLY_PAID',
          },
        });
      }

      const reviewed = await tx.feeRefundRequest.update({
        where: { id: request.id },
        data: { status: decision, reviewedBy: actorUserId, reviewedAt: new Date(), reviewNote: cleanNote },
        include: { approvedRefund: true },
      });
      await tx.schoolAuditLog.create({
        data: {
          actorUserId,
          action: decision === 'APPROVED' ? 'fees.refund.approve' : 'fees.refund.reject',
          entityType: 'FeeRefundRequest',
          entityId: request.id,
          metadata: { paymentId: request.paymentId, amount: this.moneyNumber(request.amount), note: cleanNote, refundId: refund?.id ?? null },
        },
      });
      return { ...this.refundRequestDto(reviewed), refund: refund ? this.refundDto(refund) : null, duplicate: false };
    }));
  }

  async receipt(schoolId: string, paymentId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const payment = await client.feePayment.findUnique({
        where: { id: paymentId },
        include: {
          refunds: { orderBy: { refundedAt: 'asc' } },
          invoice: { include: { ...INVOICE_DETAIL_INCLUDE, payments: false } },
        },
      });
      if (!payment) throw new NotFoundException({ code: 'FEE_PAYMENT_NOT_FOUND', message: 'The fee payment receipt was not found.' });
      return {
        ...this.paymentDto(payment),
        invoice: this.invoiceDetailDto(payment.invoice),
      };
    });
  }

  private refundRequestDto<T extends {
    id: string;
    paymentId: string;
    idempotencyKey: string;
    amount: Prisma.Decimal;
    reason: string;
    referenceNumber: string | null;
    status: string;
    requestedBy: string;
    reviewedBy: string | null;
    reviewedAt: Date | null;
    reviewNote: string | null;
    createdAt: Date;
  }>(request: T) {
    return { ...request, amount: this.moneyNumber(request.amount) };
  }

  private structureDto<T extends { totalAmount: Prisma.Decimal; installments: { amount: Prisma.Decimal }[] }>(structure: T) {
    return {
      ...structure,
      totalAmount: this.moneyNumber(structure.totalAmount),
      installments: structure.installments.map((installment) => ({ ...installment, amount: this.moneyNumber(installment.amount) })),
    };
  }

  private invoiceSummaryDto(invoice: {
    id: string; invoiceNumber: string; installmentNumber: number; installmentLabel: string; issuedAt: Date; dueDate: Date;
    totalAmount: Prisma.Decimal; paidAmount: Prisma.Decimal; status: string; student: { id: string; admissionNumber: string; firstName: string; middleName: string | null; lastName: string };
    academicYear: { id: string; name: string }; items: { categoryName: string; feeName: string; amount: Prisma.Decimal }[];
  }, today: string) {
    const totalAmount = this.moneyNumber(invoice.totalAmount);
    const paidAmount = this.moneyNumber(invoice.paidAmount);
    const balance = Math.max(0, totalAmount - paidAmount);
    return {
      ...invoice,
      totalAmount,
      paidAmount,
      balance,
      displayStatus: balance > 0 && invoice.dueDate.toISOString().slice(0, 10) < today && invoice.status !== 'CANCELLED' ? 'OVERDUE' : invoice.status,
      items: invoice.items.map((item) => ({ ...item, amount: this.moneyNumber(item.amount) })),
    };
  }

  private invoiceDetailDto(invoice: {
    id: string; invoiceNumber: string; installmentNumber: number; installmentLabel: string; issuedAt: Date; dueDate: Date; totalAmount: Prisma.Decimal; paidAmount: Prisma.Decimal; status: string;
    student: { id: string; admissionNumber: string; firstName: string; middleName: string | null; lastName: string };
    academicYear: { id: string; name: string };
    items: { id: string; categoryName: string; feeName: string; amount: Prisma.Decimal }[];
    adjustments?: { id: string; amount: Prisma.Decimal; reason: string; createdAt: Date }[];
    payments?: {
      id: string; receiptNumber: string; amount: Prisma.Decimal; refundedAmount: Prisma.Decimal; method: string; status: string; referenceNumber: string | null; note: string | null; receivedAt: Date;
      refunds: { id: string; refundNumber: string; amount: Prisma.Decimal; reason: string; referenceNumber: string | null; refundedAt: Date }[];
    }[];
  }) {
    const totalAmount = this.moneyNumber(invoice.totalAmount);
    const paidAmount = this.moneyNumber(invoice.paidAmount);
    return {
      ...invoice,
      totalAmount,
      paidAmount,
      balance: Math.max(0, totalAmount - paidAmount),
      items: invoice.items.map((item) => ({ ...item, amount: this.moneyNumber(item.amount) })),
      adjustments: (invoice.adjustments ?? []).map((adjustment) => ({ ...adjustment, amount: this.moneyNumber(adjustment.amount) })),
      payments: (invoice.payments ?? []).map((payment) => ({
        ...payment,
        amount: this.moneyNumber(payment.amount),
        refundedAmount: this.moneyNumber(payment.refundedAmount),
        refunds: payment.refunds.map((refund) => ({ ...refund, amount: this.moneyNumber(refund.amount) })),
      })),
    };
  }

  private paymentDto<T extends { id: string; invoiceId: string; receiptNumber: string; amount: Prisma.Decimal; refundedAmount: Prisma.Decimal; method: string; status: string; referenceNumber: string | null; note: string | null; receivedAt: Date }>(payment: T) {
    return { ...payment, amount: this.moneyNumber(payment.amount), refundedAmount: this.moneyNumber(payment.refundedAmount) };
  }

  private refundDto<T extends { id: string; paymentId: string; refundNumber: string; amount: Prisma.Decimal; reason: string; referenceNumber: string | null; refundedAt: Date }>(refund: T) {
    return { ...refund, amount: this.moneyNumber(refund.amount) };
  }

  private moneyNumber(amount: Prisma.Decimal | null | undefined): number {
    return amount ? Number(amount.toFixed(2)) : 0;
  }

  private cents(amount: number): number {
    return Math.round(amount * 100);
  }

  private decimalString(cents: number): string {
    return (cents / 100).toFixed(2);
  }

  private reference(prefix: string): string {
    return `${prefix}-${new Date().getFullYear()}-${randomUUID().replaceAll('-', '').slice(0, 16).toUpperCase()}`;
  }

  private validateIdempotencyKey(key: string): void {
    if (!/^[A-Za-z0-9_-]{16,100}$/.test(key)) throw new BadRequestException({ code: 'IDEMPOTENCY_KEY_REQUIRED', message: 'A valid Idempotency-Key header is required.' });
  }

  private parseDate(value: string, field: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException({ code: 'INVALID_DATE', message: `Enter a valid ${field} date.` });
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new BadRequestException({ code: 'INVALID_DATE', message: `Enter a valid ${field} date.` });
    return date;
  }

  private today(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private todayDate(): Date {
    return new Date(`${this.today()}T00:00:00.000Z`);
  }

  private isUniqueConstraintError(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}

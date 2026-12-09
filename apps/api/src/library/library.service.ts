import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { TenantDatabaseClientManager } from '../database/tenant-database-client-manager.service.js';
import type { CreateLibraryBookDto } from './dto/create-library-book.dto.js';
import type { CreateLibraryCopyDto } from './dto/create-library-copy.dto.js';
import type { CreateLibraryLoanDto } from './dto/create-library-loan.dto.js';
import type { UpdateLibraryCopyStatusDto } from './dto/update-library-copy-status.dto.js';

const MAX_ACTIVE_LOANS = 5;
const MAX_LOAN_DAYS = 90;

@Injectable()
export class LibraryService {
  constructor(private readonly tenantDatabases: TenantDatabaseClientManager) {}

  async adminOverview(schoolId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const [books, students, loans] = await Promise.all([
        client.libraryBook.findMany({ include: { copies: { orderBy: { accessionNumber: 'asc' } } }, orderBy: [{ title: 'asc' }, { author: 'asc' }], take: 1000 }),
        client.student.findMany({ where: { status: 'ACTIVE', enrollments: { some: { status: 'ACTIVE', academicYear: { isCurrent: true } } } }, select: { id: true, admissionNumber: true, firstName: true, lastName: true }, orderBy: [{ lastName: 'asc' }, { firstName: 'asc' }], take: 1000 }),
        client.libraryLoan.findMany({ where: { returnedAt: null }, include: { student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } }, copy: { include: { book: true } } }, orderBy: [{ dueDate: 'asc' }, { checkedOutAt: 'asc' }], take: 1000 }),
      ]);
      return { books, students, loans };
    });
  }

  async parentLoans(schoolId: string, parentId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const links = await client.portalGuardianAccount.findMany({ where: { platformUserId: parentId }, select: { guardianId: true } });
      const guardianIds = [...new Set(links.map(({ guardianId }) => guardianId))];
      if (!guardianIds.length) return { items: [] };
      const students = await client.studentGuardian.findMany({ where: { guardianId: { in: guardianIds }, student: { status: { in: ['ACTIVE', 'GRADUATED'] } } }, select: { studentId: true } });
      const studentIds = [...new Set(students.map(({ studentId }) => studentId))];
      if (!studentIds.length) return { items: [] };
      const items = await client.libraryLoan.findMany({ where: { studentId: { in: studentIds }, returnedAt: null }, include: { student: { select: { id: true, admissionNumber: true, firstName: true, lastName: true } }, copy: { include: { book: { select: { title: true, author: true, category: true } } } } }, orderBy: [{ dueDate: 'asc' }, { checkedOutAt: 'asc' }], take: 200 });
      return { items };
    });
  }

  async createBook(schoolId: string, actorId: string, input: CreateLibraryBookDto) {
    const title = input.title.trim();
    const author = input.author.trim();
    if (!title || !author) throw new BadRequestException({ code: 'INVALID_BOOK_DETAILS', message: 'Book title and author are required.' });
    const isbn = input.isbn?.trim().replaceAll('-', '').toUpperCase() || null;
    try {
      return await this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
        const book = await tx.libraryBook.create({ data: { title, author, publisher: input.publisher?.trim() || null, isbn, category: input.category?.trim() || null, createdBy: actorId } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'library.book.create', entityType: 'LibraryBook', entityId: book.id, metadata: { title, author, isbn } } });
        return book;
      }));
    } catch (error) {
      if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'BOOK_ISBN_ALREADY_EXISTS', message: 'A book with this ISBN already exists.' });
      throw error;
    }
  }

  async createCopy(schoolId: string, actorId: string, input: CreateLibraryCopyDto) {
    const accessionNumber = input.accessionNumber.trim().toUpperCase();
    if (!accessionNumber) throw new BadRequestException({ code: 'INVALID_ACCESSION_NUMBER', message: 'An accession number is required.' });
    try {
      return await this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
        const book = await tx.libraryBook.findUnique({ where: { id: input.bookId }, select: { id: true, title: true } });
        if (!book) throw new NotFoundException({ code: 'BOOK_NOT_FOUND', message: 'The selected book was not found.' });
        const copy = await tx.libraryCopy.create({ data: { bookId: book.id, accessionNumber } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'library.copy.create', entityType: 'LibraryCopy', entityId: copy.id, metadata: { bookId: book.id, title: book.title, accessionNumber } } });
        return copy;
      }));
    } catch (error) {
      if (this.isUniqueConstraint(error)) throw new ConflictException({ code: 'ACCESSION_NUMBER_ALREADY_EXISTS', message: 'This accession number is already in use.' });
      throw error;
    }
  }

  async setCopyStatus(schoolId: string, actorId: string, copyId: string, input: UpdateLibraryCopyStatusDto) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "LibraryCopy" WHERE "id" = ${copyId}::uuid FOR UPDATE`;
      const copy = await tx.libraryCopy.findUnique({ where: { id: copyId }, select: { id: true, status: true, accessionNumber: true } });
      if (!copy) throw new NotFoundException({ code: 'COPY_NOT_FOUND', message: 'The library copy was not found.' });
      if (copy.status === 'LOANED') throw new ConflictException({ code: 'COPY_HAS_ACTIVE_LOAN', message: 'Return or resolve the active loan before changing this copy status.' });
      const updated = await tx.libraryCopy.update({ where: { id: copyId }, data: { status: input.status } });
      await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'library.copy.status', entityType: 'LibraryCopy', entityId: copyId, metadata: { accessionNumber: copy.accessionNumber, from: copy.status, to: input.status } } });
      return updated;
    }));
  }

  async checkout(schoolId: string, actorId: string, input: CreateLibraryLoanDto) {
    const dueDate = this.parseDate(input.dueDate);
    const today = this.todayDate();
    if (dueDate < today) throw new BadRequestException({ code: 'DUE_DATE_IN_PAST', message: 'The due date cannot be in the past.' });
    if (dueDate > new Date(today.getTime() + MAX_LOAN_DAYS * 86_400_000)) throw new BadRequestException({ code: 'LOAN_TOO_LONG', message: `A library loan cannot exceed ${MAX_LOAN_DAYS} days.` });
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => client.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "LibraryCopy" WHERE "id" = ${input.copyId}::uuid FOR UPDATE`;
      await tx.$queryRaw`SELECT "id" FROM "Student" WHERE "id" = ${input.studentId}::uuid FOR UPDATE`;
      const [copy, student] = await Promise.all([
        tx.libraryCopy.findUnique({ where: { id: input.copyId }, include: { book: { select: { title: true } } } }),
        tx.student.findUnique({ where: { id: input.studentId }, select: { id: true, status: true, enrollments: { where: { status: 'ACTIVE', academicYear: { isCurrent: true } }, select: { id: true } } } }),
      ]);
      if (!copy) throw new NotFoundException({ code: 'COPY_NOT_FOUND', message: 'The library copy was not found.' });
      if (copy.status !== 'AVAILABLE') throw new ConflictException({ code: 'COPY_UNAVAILABLE', message: 'The selected copy is not available for checkout.' });
      if (!student || student.status !== 'ACTIVE' || !student.enrollments.length) throw new BadRequestException({ code: 'STUDENT_NOT_CURRENTLY_ENROLLED', message: 'Choose a student with an active current-year enrollment.' });
      const activeLoanCount = await tx.libraryLoan.count({ where: { studentId: student.id, returnedAt: null } });
      if (activeLoanCount >= MAX_ACTIVE_LOANS) throw new ConflictException({ code: 'STUDENT_LOAN_LIMIT', message: `A student can have at most ${MAX_ACTIVE_LOANS} active library loans.` });
      const loan = await tx.libraryLoan.create({ data: { copyId: copy.id, studentId: student.id, dueDate, issuedBy: actorId }, include: { student: { select: { admissionNumber: true, firstName: true, lastName: true } }, copy: { include: { book: true } } } });
      await tx.libraryCopy.update({ where: { id: copy.id }, data: { status: 'LOANED' } });
      await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'library.loan.checkout', entityType: 'LibraryLoan', entityId: loan.id, metadata: { studentId: student.id, copyId: copy.id, bookTitle: copy.book.title, dueDate: input.dueDate } } });
      return loan;
    }));
  }

  async returnCopy(schoolId: string, actorId: string, loanId: string) {
    return this.tenantDatabases.withSchoolClient(schoolId, async (client) => {
      const reference = await client.libraryLoan.findUnique({ where: { id: loanId }, select: { copyId: true } });
      if (!reference) throw new NotFoundException({ code: 'LOAN_NOT_FOUND', message: 'The library loan was not found.' });
      return client.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "LibraryCopy" WHERE "id" = ${reference.copyId}::uuid FOR UPDATE`;
        const loan = await tx.libraryLoan.findUnique({ where: { id: loanId }, include: { copy: { select: { id: true, accessionNumber: true, book: { select: { title: true } } } } } });
        if (!loan) throw new NotFoundException({ code: 'LOAN_NOT_FOUND', message: 'The library loan was not found.' });
        if (loan.returnedAt) throw new ConflictException({ code: 'LOAN_ALREADY_RETURNED', message: 'This library copy has already been returned.' });
        const returnedAt = new Date();
        await tx.libraryLoan.update({ where: { id: loanId }, data: { returnedAt, returnedBy: actorId } });
        await tx.libraryCopy.update({ where: { id: loan.copy.id }, data: { status: 'AVAILABLE' } });
        await tx.schoolAuditLog.create({ data: { actorUserId: actorId, action: 'library.loan.return', entityType: 'LibraryLoan', entityId: loanId, metadata: { accessionNumber: loan.copy.accessionNumber, bookTitle: loan.copy.book.title } } });
        return { id: loanId, returnedAt };
      });
    });
  }

  private parseDate(value: string): Date {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new BadRequestException({ code: 'INVALID_DATE', message: 'The due date must use YYYY-MM-DD format.' });
    const date = new Date(`${value}T00:00:00.000Z`);
    if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new BadRequestException({ code: 'INVALID_DATE', message: 'The due date must be a real calendar date.' });
    return date;
  }

  private todayDate(): Date {
    const now = new Date();
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  }

  private isUniqueConstraint(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}

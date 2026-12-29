import { canPerform } from '../../../core/navigation/sidebar.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import { LibraryService } from '../services/library.service';
import { DatePickerComponent } from '../students/date-picker/date-picker.component';
import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { SessionService } from '../../../core/auth/session.service';

interface LibraryCopy { id: string; accessionNumber: string; status: 'AVAILABLE' | 'LOANED' | 'LOST' | 'REPAIR'; }
interface LibraryBook { id: string; title: string; author: string; publisher: string | null; isbn: string | null; category: string | null; copies: LibraryCopy[]; }
interface LibraryStudent { id: string; admissionNumber: string; firstName: string; lastName: string; }
interface LibraryLoan { id: string; dueDate: string; checkedOutAt: string; student: LibraryStudent; copy: LibraryCopy & { book: LibraryBook }; }
interface LibraryOverview { books: LibraryBook[]; students: LibraryStudent[]; loans: LibraryLoan[]; }

@Component({
  selector: 'app-school-library-page',
  imports: [TranslatePipe, DatePipe, FormsModule, RouterLink, DatePickerComponent],
  templateUrl: './library.page.html',

  styleUrl: './library.page.scss',
})
export class SchoolLibraryPage implements OnInit {
  private readonly changes = inject(ChangeDetectorRef);
  readonly canWrite = canPerform('school:library:manage');

  readonly language = inject(LanguageService);
  private readonly api = inject(LibraryService);
  private readonly sessions = inject(SessionService);
  private readonly router = inject(Router);
  overview: LibraryOverview | null = null;
  bookForm = { title: '', author: '', publisher: '', isbn: '', category: '' };
  copyForm = { bookId: '', accessionNumber: '' };
  readonly minDueDate = this.today();
  loanForm = { studentId: '', copyId: '', dueDate: this.dateAfter(14) };
  loading = true;
  saving = false;
  actionId = '';
  error = '';
  success = '';

  get books(): LibraryBook[] { return this.overview?.books ?? []; }
  get students(): LibraryStudent[] { return this.overview?.students ?? []; }
  get loans(): LibraryLoan[] { return this.overview?.loans ?? []; }
  get copies(): (LibraryCopy & { book: LibraryBook })[] { return this.books.flatMap((book) => book.copies.map((copy) => ({ ...copy, book }))); }
  get availableCopies(): (LibraryCopy & { book: LibraryBook })[] { return this.copies.filter(({ status }) => status === 'AVAILABLE'); }
  get totalCopies(): number { return this.copies.length; }
  get overdueCount(): number { return this.loans.filter(({ dueDate }) => this.isOverdue(dueDate)).length; }
  get availableCount(): number { return this.copies.filter(({ status }) => status === 'AVAILABLE').length; }

  async ngOnInit(): Promise<void> { await this.refresh(); }

  async refresh(): Promise<void> {
    this.loading = true; this.error = '';
    try {
      this.overview = await firstValueFrom(this.api.get<LibraryOverview>('/library/admin'));
      if (!this.copyForm.bookId) this.copyForm.bookId = this.books[0]?.id ?? '';
      if (!this.loanForm.studentId) this.loanForm.studentId = this.students[0]?.id ?? '';
      if (!this.loanForm.copyId || !this.availableCopies.some(({ id }) => id === this.loanForm.copyId)) this.loanForm.copyId = this.availableCopies[0]?.id ?? '';
    } catch (error: unknown) { this.error = this.apiMessage(error) ?? 'The library workspace could not be loaded.'; }
    finally { this.loading = false; this.changes.markForCheck(); }
  }

  async createBook(): Promise<void> {
    await this.submit('Book added to the catalog.', () => firstValueFrom(this.api.post('/library/admin/books', this.bookForm)), () => { this.bookForm = { title: '', author: '', publisher: '', isbn: '', category: '' }; });
  }

  async createCopy(): Promise<void> {
    await this.submit('Copy added to the collection.', () => firstValueFrom(this.api.post('/library/admin/copies', this.copyForm)), () => { this.copyForm.accessionNumber = ''; });
  }

  async checkout(): Promise<void> {
    await this.submit('Book checked out to the student.', () => firstValueFrom(this.api.post('/library/admin/loans', this.loanForm)), () => { this.loanForm.dueDate = this.dateAfter(14); });
  }

  async returnCopy(loan: LibraryLoan): Promise<void> {
    await this.runAction(`Loan ${loan.id}`, 'Book returned and marked available.', () => firstValueFrom(this.api.post(`/library/admin/loans/${loan.id}/return`, {})));
  }

  async setCopyStatus(copy: LibraryCopy, status: 'AVAILABLE' | 'LOST' | 'REPAIR'): Promise<void> {
    await this.runAction(copy.id, `Copy marked ${status.toLowerCase()}.`, () => firstValueFrom(this.api.patch(`/library/admin/copies/${copy.id}/status`, { status })));
  }

  isOverdue(dueDate: string): boolean { return dueDate.slice(0, 10) < this.today(); }

  async logout(): Promise<void> { await this.sessions.logout(); await this.router.navigateByUrl('/login'); }

  private async submit(message: string, action: () => Promise<unknown>, reset: () => void): Promise<void> {
    this.saving = true; this.error = ''; this.success = '';
    try { await action(); reset(); await this.refresh(); this.success = message; }
    catch (error: unknown) { this.error = this.apiMessage(error) ?? 'The library change could not be saved.'; }
    finally { this.saving = false; this.changes.markForCheck(); }
  }

  private async runAction(id: string, message: string, action: () => Promise<unknown>): Promise<void> {
    this.actionId = id; this.error = ''; this.success = '';
    try { await action(); await this.refresh(); this.success = message; }
    catch (error: unknown) { this.error = this.apiMessage(error) ?? 'The library change could not be saved.'; }
    finally { this.actionId = ''; this.changes.markForCheck(); }
  }

  private apiMessage(error: unknown): string | undefined {
    if (typeof error !== 'object' || error === null || !('error' in error)) return undefined;
    const response = error.error;
    return typeof response === 'object' && response !== null && 'message' in response && typeof response.message === 'string' ? response.message : undefined;
  }

  private today(): string {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  }

  private dateAfter(days: number): string {
    const date = new Date(); date.setDate(date.getDate() + days);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  }
}

import { Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslatePipe } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { StudentsService } from '../../services/students.service';

export interface GuardianContact {
  id?: string;
  updatedAt?: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string | null;
}

@Component({
  selector: 'app-guardian-contact',
  imports: [FormsModule, TranslatePipe],
  templateUrl: './guardian-contact.component.html',
  styleUrl: './guardian-contact.component.scss',
})
export class GuardianContactComponent {
  readonly studentId = input.required<string>();
  readonly contact = input.required<GuardianContact>();
  readonly saved = output<void>();
  readonly reload = output<void>();
  readonly busy = signal(false);
  readonly message = signal('');
  readonly draft = signal<GuardianContact | null>(null);
  private readonly api = inject(StudentsService);

  edit(): void {
    this.message.set('');
    this.draft.set({ ...this.contact() });
  }

  async save(): Promise<void> {
    const draft = this.draft();
    if (!draft?.id || !draft.updatedAt || this.busy() || this.message() === 'guardian_stale') return;
    this.busy.set(true);
    this.message.set('');
    try {
      await firstValueFrom(this.api.put('/students/' + this.studentId() + '/guardians/' + draft.id + '/contact', {
        guardianFirstName: draft.firstName.trim(), guardianLastName: draft.lastName.trim(),
        guardianPhone: draft.phone.trim(), guardianEmail: draft.email?.trim() || undefined,
        expectedUpdatedAt: draft.updatedAt,
      }));
      this.draft.set(null);
      this.saved.emit();
    } catch (error) {
      const response = error as { status?: number; error?: { code?: string } };
      this.message.set(response.error?.code === 'GUARDIAN_PHONE_TAKEN' ? 'guardian_duplicate'
        : response.status === 409 || response.status === 404 ? 'guardian_stale'
        : response.status === 400 ? 'guardian_invalid' : 'guardian_save_failed');
    } finally {
      this.busy.set(false);
    }
  }
}

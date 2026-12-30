import { Component, inject, input, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { TranslatePipe } from '@ngx-translate/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { StaffService } from '../../services/staff.service';

interface Teacher { id: string; email: string | null; firstName: string; lastName: string }

@Component({
  selector: 'app-teacher-login',
  imports: [TranslatePipe, FormsModule],
  templateUrl: './teacher-login.component.html',
  styleUrl: './teacher-login.component.scss',
})
export class TeacherLoginComponent {
  readonly teacher = input.required<Teacher>();
  private readonly api = inject(StaffService);
  readonly status = signal<'ready' | 'busy' | 'created' | 'linked' | 'exists' | 'failed'>('ready');
  readonly temporary = signal('');
  emailInput = '';

  async saveEmail(): Promise<void> {
    const teacher = this.teacher();
    if (teacher.email || this.status() === 'busy') return;
    this.status.set('busy');
    try {
      const saved = await firstValueFrom(this.api.post<{ email: string }>(
        '/staff/' + teacher.id + '/login-email', { email: this.emailInput.trim() },
      ));
      teacher.email = saved.email;
      this.status.set('ready');
    } catch {
      this.status.set('failed');
    }
  }

  async create(): Promise<void> {
    const { email, firstName, lastName } = this.teacher();
    if (!email || !['ready', 'failed'].includes(this.status())) return;
    this.status.set('busy');
    try {
      const initialPassword = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(18))));
      const result = await firstValueFrom(this.api.post<{ accountCreated: boolean }>('/members', {
        email, firstName, lastName, roleCode: 'TEACHER', teacherStaffId: this.teacher().id, initialPassword,
      }));
      if (result.accountCreated) this.temporary.set(initialPassword);
      this.status.set(result.accountCreated ? 'created' : 'linked');
    } catch (error) {
      this.status.set(error instanceof HttpErrorResponse && error.error?.code === 'SCHOOL_MEMBER_EXISTS' ? 'exists' : 'failed');
    }
  }
}

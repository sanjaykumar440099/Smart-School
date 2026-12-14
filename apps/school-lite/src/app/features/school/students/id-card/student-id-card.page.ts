import { AsyncPipe, DOCUMENT } from '@angular/common';
import { Component, inject } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { catchError, map, of, switchMap } from 'rxjs';
import { TenantBrandingService } from '../../../../core/tenant/tenant-branding.service';
import { StudentsService } from '../../services/students.service';

interface CardStudent {
  firstName: string;
  middleName: string | null;
  lastName: string;
  admissionNumber: string;
  enrollments: {
    status: string;
    academicYear: { name: string; isCurrent: boolean };
    section: { name: string; schoolClass: { name: string } };
  }[];
}

@Component({
  selector: 'app-student-id-card',
  imports: [AsyncPipe, RouterLink, TranslatePipe],
  templateUrl: './student-id-card.page.html',
  styleUrl: './student-id-card.page.scss',
})
export class StudentIdCardPage {
  readonly brand = inject(TenantBrandingService);
  private readonly document = inject(DOCUMENT);
  private readonly students = inject(StudentsService);
  readonly card = inject(ActivatedRoute).paramMap.pipe(
    switchMap(params => this.students.get<CardStudent>('/students/' + params.get('studentId')).pipe(
      map(student => ({
        student,
        enrollment: student.enrollments.find(e => e.status === 'ACTIVE' && e.academicYear.isCurrent),
      })),
      catchError(() => of({ student: null, enrollment: undefined })),
    )),
  );

  print(): void { this.document.defaultView?.print(); }
}

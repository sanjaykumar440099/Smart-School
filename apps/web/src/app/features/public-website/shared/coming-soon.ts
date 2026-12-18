import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { TenantBranding } from '../../../core/tenant/tenant-branding.model';

@Component({
  selector: 'school-coming-soon',
  imports: [RouterLink],
  templateUrl: './coming-soon.html',
  styleUrl: './coming-soon.scss',
})
export class ComingSoon {
  readonly school = input.required<Pick<TenantBranding, 'schoolName' | 'logoUrl' | 'defaultLanguage'>>();
}

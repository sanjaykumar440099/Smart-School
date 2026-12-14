import { Component, inject } from '@angular/core';
import { TenantBrandingService } from '../../../core/tenant/tenant-branding.service';
import { RouterLink } from '@angular/router';
@Component({
  selector: 'app-home-page',
  imports: [RouterLink],
  templateUrl: './home.page.html',
  styleUrl: './home.page.scss',
})
export class HomePage {
  readonly brand = inject(TenantBrandingService);
}

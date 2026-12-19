import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { TenantBrandingService } from '../../core/tenant/tenant-branding.service';
import { WebsiteView } from '../../../../../web/src/app/features/public-website/shared/site';
import { Published } from '../../../../../web/src/app/features/public-website/models/site';
import { HomePage } from '../site/home/home.page';
import { ComingSoon } from '../../../../../web/src/app/features/public-website/shared/coming-soon';
@Component({
  selector: 'public-school-site',
  imports: [WebsiteView, HomePage, ComingSoon],
  templateUrl: './public.html',
  styleUrl: './public.scss',
})
export class PublicSite {
  readonly platform = ['localhost', '127.0.0.1', '[::1]'].includes(
    location.hostname,
  );
  readonly brand = inject(TenantBrandingService);
  private route=inject(ActivatedRoute).snapshot;
  readonly slug = this.route.paramMap.get('slug') ?? (this.route.paramMap.has('token') ? 'verify-result' : location.pathname.replace(/\/$/,'')==='/results' ? 'results':'');
  readonly site = signal<Published | null>(null);
  readonly fallback = signal(false);
  readonly asset = (id: string) =>
    environment.apiUrl +
    '/public/website/media/' +
    id +
    '?tenantHost=' +
    encodeURIComponent(location.hostname);
  constructor() {
    const http = inject(HttpClient);
    if (this.platform) {
      this.fallback.set(true);
      return;
    }
    http
      .get<Published>('/api/v1/public/website', { timeout: 8000 })
      .subscribe({
        next: (v) =>
          v?.content?.settings && v.content.lists && v.template
            ? this.site.set(v)
            : this.fallback.set(true),
        error: () => this.fallback.set(true),
      });
  }
}

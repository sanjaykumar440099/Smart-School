import { LanguageService } from '../../core/i18n/language.service';
import { TranslatePipe } from '@ngx-translate/core';
import '@angular/common/locales/global/en-IN';
import { Component, inject } from '@angular/core';
import { AsyncPipe, CurrencyPipe, DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { SchoolOverviewService } from './services/school-overview.service';
import { TenantBrandingService } from '../../core/tenant/tenant-branding.service';

@Component({
  selector: 'app-school-overview',
  imports: [TranslatePipe, AsyncPipe, CurrencyPipe, DatePipe, RouterLink],
  templateUrl: './overview.page.html',
  styleUrl: './overview.page.scss',
})
export class OverviewPage {
  readonly language = inject(LanguageService);
  readonly brand = inject(TenantBrandingService);
  readonly overview = inject(SchoolOverviewService).load();
  readonly actions = [
    ['students/new', 'add_student', 'person-plus'], ['communications', 'notices', 'megaphone'],
    ['analytics', 'view_reports', 'bar-chart'], ['fees', 'manage_fees', 'wallet2'],
  ];
}


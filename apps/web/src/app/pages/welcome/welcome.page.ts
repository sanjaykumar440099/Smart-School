import { Component, inject } from '@angular/core';
import { IonContent } from '@ionic/angular';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import {
  LanguageService,
  SupportedLanguage,
} from '../../core/i18n/language.service';
import { TenantBrandingService } from '../../core/tenant/tenant-branding.service';

@Component({
  selector: 'app-welcome-page',
  imports: [IonContent, RouterLink, TranslatePipe],
  templateUrl: './welcome.page.html',
  styleUrl: './welcome.page.scss',
})
export class WelcomePage {
  readonly language = inject(LanguageService);
  readonly branding = inject(TenantBrandingService);

  changeLanguage(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    if (value === 'en' || value === 'hi') {
      void this.language.setLanguage(value as SupportedLanguage);
    }
  }
}

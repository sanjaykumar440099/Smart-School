import '@angular/common/locales/global/hi';
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { computed, inject, Injectable, PLATFORM_ID } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { firstValueFrom } from 'rxjs';
import { TenantBrandingService } from '../tenant/tenant-branding.service';

export type SupportedLanguage = 'en' | 'hi';

const LANGUAGE_STORAGE_KEY = 'smart-school.language';

@Injectable({ providedIn: 'root' })
export class LanguageService {
  private readonly translate = inject(TranslateService);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly branding = inject(TenantBrandingService);
  private readonly browserWindow = isPlatformBrowser(this.platformId)
    ? this.document.defaultView
    : null;

  private preferenceKey = LANGUAGE_STORAGE_KEY;

  readonly currentLanguage = computed<SupportedLanguage>(() =>
    this.translate.currentLang() === 'hi' ? 'hi' : 'en',
  );

  readonly locale = computed(() => this.currentLanguage() === 'hi' ? 'hi-IN' : 'en-IN');

  async initialize(userId?: string): Promise<void> {
    this.preferenceKey = userId ? LANGUAGE_STORAGE_KEY + '.' + userId : LANGUAGE_STORAGE_KEY;
    this.translate.addLangs(['en', 'hi']);
    const language = this.readPreference(this.preferenceKey, this.readPreference(LANGUAGE_STORAGE_KEY, this.branding.branding().defaultLanguage));
    await firstValueFrom(this.translate.use(language));
    this.document.documentElement.lang = this.currentLanguage();
  }

  async setLanguage(language: SupportedLanguage): Promise<void> {
    await firstValueFrom(this.translate.use(language));
    this.document.documentElement.lang = this.currentLanguage();

    try {
      this.browserWindow?.localStorage.setItem(this.preferenceKey, language);
    } catch {
      // The selected language still applies when browser storage is unavailable.
    }
  }

  private readPreference(key: string, fallback: SupportedLanguage): SupportedLanguage {
    try {
      const savedLanguage = this.browserWindow?.localStorage.getItem(key);
      if (savedLanguage === 'en' || savedLanguage === 'hi') {
        return savedLanguage;
      }
    } catch {
      return fallback;
    }

    return fallback;
  }
}
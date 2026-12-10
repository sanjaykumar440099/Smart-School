import { DOCUMENT, ViewportScroller } from '@angular/common';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import {
  ApplicationConfig,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { routes } from './app.routes';
import { LanguageService } from './core/i18n/language.service';
import { TenantConfigService } from './core/tenant/tenant-config.service';
import { authInterceptor } from './core/auth/auth.interceptor';

export function initializeSmartSchoolApp(): Promise<void> {
  const tenantConfig = inject(TenantConfigService);
  const language = inject(LanguageService);
  return (async () => {
    await tenantConfig.initialize();
    await language.initialize();
  })();
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideAppInitializer(() => {
      const document = inject(DOCUMENT);
      inject(ViewportScroller).setOffset(() => [
        0, document.querySelector<HTMLElement>('app-platform-shell .toolbar')?.offsetHeight ?? 0,
      ]);
    }),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideRouter(routes, withInMemoryScrolling({
      anchorScrolling: 'enabled',
      scrollPositionRestoration: 'enabled',
    })),
    provideTranslateService({
      loader: provideTranslateHttpLoader({
        prefix: '/assets/i18n/',
        suffix: '.json',
      }),
      fallbackLang: 'en',
      lang: 'en',
    }),
    provideAppInitializer(initializeSmartSchoolApp),
  ],
};

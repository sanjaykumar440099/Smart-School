import { ThemeService } from '../../../web/src/app/core/theme/theme.service';
import { SessionService } from './core/auth/session.service';
import { adminFeedbackInterceptor } from '../../../web/src/app/core/feedback/admin-feedback.interceptor';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { LanguageService } from './core/i18n/language.service';
import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, withInMemoryScrolling } from '@angular/router';
import { TenantConfigService } from './core/tenant/tenant-config.service';
import { authInterceptor } from './core/auth/auth.interceptor';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideAppInitializer(() => {
      const theme = inject(ThemeService);
      const session = inject(SessionService);
      const lang = inject(LanguageService);
      const tenant = inject(TenantConfigService);
      return tenant.initialize().then(() => {
        session.validateSchool();
        return theme.start(session.session, lang.currentLanguage, true, tenant.mode, tenant.locked);
      });
    }),
    provideRouter(routes, withInMemoryScrolling({ scrollPositionRestoration: 'top', anchorScrolling: 'enabled' })),
    provideHttpClient(withInterceptors([adminFeedbackInterceptor, authInterceptor])),
    provideTranslateService({
      fallbackLang: 'en',
      loader: provideTranslateHttpLoader({ prefix: '/assets/i18n/', suffix: '.json' }),
    }),
    provideAppInitializer(() => {
      const language = inject(LanguageService);
      return language.initialize();
    }),
  ],
};

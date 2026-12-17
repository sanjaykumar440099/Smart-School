import { MobileTenantService, mobileTenantInterceptor } from './core/services/mobile-tenant.service';
import { NATIVE_SCHOOL_HOST } from '../../../web/src/app/core/auth/session.service';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { LocaleService } from './core/services/locale.service';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig, inject, provideAppInitializer } from '@angular/core';
import { RouteReuseStrategy, provideRouter } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { authInterceptor } from '../../../web/src/app/core/auth/auth.interceptor';
import { TenantConfigService } from '../../../web/src/app/core/tenant/tenant-config.service';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideTranslateService({
      fallbackLang: 'en',
      loader: provideTranslateHttpLoader({ prefix: '/assets/i18n/', suffix: '.json' }),
    }),
    provideAppInitializer(() => inject(LocaleService).init()),
    provideHttpClient(withInterceptors([mobileTenantInterceptor, authInterceptor])),
    {
      provide: NATIVE_SCHOOL_HOST,
      useFactory: () => {
        const tenant = inject(MobileTenantService);
        return tenant.native ? tenant.host : null;
      },
    },
    provideAppInitializer(() => inject(MobileTenantService).initialize(inject(TenantConfigService))),
    provideRouter(routes),
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular(),
  ],
};

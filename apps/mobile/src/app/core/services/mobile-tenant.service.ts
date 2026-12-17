import { Injectable, inject, signal } from '@angular/core';
import { HttpInterceptorFn } from '@angular/common/http';
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';
import { TenantConfigService } from '../../../../../web/src/app/core/tenant/tenant-config.service';
@Injectable({ providedIn: 'root' })
export class MobileTenantService {
  readonly native = Capacitor.isNativePlatform();
  readonly host = signal('');
  async initialize(config: TenantConfigService) {
    if (!this.native) return config.initialize();
    const { value } = await Preferences.get({ key: 'schoolHost' });
    return value ? this.select(value, config) : false;
  }
  async select(input: string, config: TenantConfigService) {
    const host = input.toLowerCase().trim();
    if (!/^(?:[a-z0-9][a-z0-9-]{0,62}\.)+[a-z0-9-]{2,63}$/.test(host)) return false;
    this.host.set(host);
    if (!(await config.initialize(host))) {
      this.host.set('');
      return false;
    }
    await Preferences.set({ key: 'schoolHost', value: host });
    return true;
  }
  async forget() {
    this.host.set('');
    await Preferences.remove({ key: 'schoolHost' });
    location.reload();
  }
}
export const mobileTenantInterceptor: HttpInterceptorFn = (req, next) => {
  const host = inject(MobileTenantService).host();
  return next(
    host && req.url.startsWith('/api/v1/') ? req.clone({ setHeaders: { 'X-Tenant-Host': host } }) : req,
  );
};

import { DOCUMENT } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { TenantBrandingService } from './tenant-branding.service';

interface PublicTenantConfig {
  tenant: { id: string; name: string; slug: string };
  branding: {
    browserTitle: string;
    logoUrl: string | null;
    faviconUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    backgroundColor: string;
    headerColor: string;
    sidebarColor: string;
    themeMode: 'LIGHT' | 'DARK';
    approvedFont: string;
    loginPageVariant: string;
    defaultLanguage: 'EN' | 'HI';
  };
  modules: string[];
}

export function isLocalDevelopmentHost(hostname: string | undefined): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

@Injectable({ providedIn: 'root' })
export class TenantConfigService {
  private readonly http = inject(HttpClient);
  private readonly branding = inject(TenantBrandingService);
  private readonly document = inject(DOCUMENT);

  async initialize(tenantHost?:string): Promise<boolean> {
    const hostname = tenantHost??this.document.defaultView?.location.hostname.toLowerCase();
    if (isLocalDevelopmentHost(hostname)) return false;

    try {
      const config = await firstValueFrom(
        this.http.get<PublicTenantConfig>('/api/v1/public/tenant-config', { timeout: 5000 }),
      );
      this.branding.apply({
        schoolName: config.tenant.name,
        browserTitle: config.branding.browserTitle,
        logoUrl: config.branding.logoUrl,
        faviconUrl: config.branding.faviconUrl,
        primaryColor: config.branding.primaryColor,
        secondaryColor: config.branding.secondaryColor,
        accentColor: config.branding.accentColor,
        backgroundColor: config.branding.backgroundColor,
        headerColor: config.branding.headerColor,
        sidebarColor: config.branding.sidebarColor,
        themeMode: config.branding.themeMode === 'DARK' ? 'dark' : 'light',
        defaultLanguage: config.branding.defaultLanguage === 'HI' ? 'hi' : 'en',
      });
      return true;
    } catch {
      return false;
    }
  }
}

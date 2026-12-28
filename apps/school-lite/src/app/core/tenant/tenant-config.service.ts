import { HttpClient } from "@angular/common/http";
import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { TenantBrandingService } from "./tenant-branding.service";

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
    allowUserThemeOverride?: boolean;
    systemTheme?: boolean;
    themeMode: "LIGHT" | "DARK";
    approvedFont: string;
    loginPageVariant: string;
    defaultLanguage: "EN" | "HI";
  };
  modules: string[];
}

@Injectable({ providedIn: "root" })
export class TenantConfigService {
  private readonly http = inject(HttpClient);
  private readonly branding = inject(TenantBrandingService);

  mode: "LIGHT" | "DARK" | "SYSTEM" = "SYSTEM";
  locked = false;
  schoolId?: string;
  async initialize(): Promise<void> {
    try {
      const config = await firstValueFrom(
        this.http.get<PublicTenantConfig>("/api/v1/public/tenant-config", {
          timeout: 5000,
        }),
      );
      this.schoolId = config.tenant.id;
      this.mode = config.branding.systemTheme ? "SYSTEM" : config.branding.themeMode;
      this.locked = config.branding.allowUserThemeOverride === false;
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
        themeMode: config.branding.themeMode === "DARK" ? "dark" : "light",
        defaultLanguage: config.branding.defaultLanguage === "HI" ? "hi" : "en",
        approvedFont: config.branding.approvedFont,
      });
    } catch {
      // Unknown development hosts and offline API startup use the platform defaults.
    }
  }
}

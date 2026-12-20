export interface TenantConfigDto {
  tenant: {
    id: string;
    name: string;
    slug: string;
  };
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
    themeMode: 'LIGHT' | 'DARK';
    approvedFont: string;
    loginPageVariant: string;
    defaultLanguage: 'EN' | 'HI';
  };
  modules: string[];
}

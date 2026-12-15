export type ThemeMode = "light" | "dark";
export type SupportedLanguage = "en" | "hi";

export interface TenantBranding {
  schoolName: string;
  browserTitle: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  headerColor: string;
  sidebarColor: string;
  themeMode: ThemeMode;
  defaultLanguage: SupportedLanguage;
  approvedFont: string;
}

export const DEFAULT_TENANT_BRANDING: TenantBranding = {
  schoolName: "Smart School",
  browserTitle: "Smart School",
  logoUrl: null,
  faviconUrl: null,
  primaryColor: "#087355",
  secondaryColor: "#168b87",
  accentColor: "#e7a34a",
  backgroundColor: "#f5f7fc",
  headerColor: "#ffffff",
  sidebarColor: "#eef1fb",
  themeMode: "light",
  defaultLanguage: "en",
  approvedFont: "system",
};

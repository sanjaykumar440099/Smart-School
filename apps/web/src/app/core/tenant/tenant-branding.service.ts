import { DOCUMENT } from '@angular/common';
import { computed, inject, Injectable, signal } from '@angular/core';
import {
  DEFAULT_TENANT_BRANDING,
  TenantBranding,
  ThemeMode,
} from './tenant-branding.model';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const DARK_BACKGROUND = '#111827';

@Injectable({ providedIn: 'root' })
export class TenantBrandingService {
  private readonly document = inject(DOCUMENT);
  private readonly current = signal<TenantBranding>(DEFAULT_TENANT_BRANDING);

  readonly branding = this.current.asReadonly();
  readonly schoolName = computed(() => this.current().schoolName);

  constructor() {
    this.apply(DEFAULT_TENANT_BRANDING);
  }

  apply(input: Partial<TenantBranding>): void {
    const branding = this.normalize(input);
    const root = this.document.documentElement;
    const darkMode = branding.themeMode === 'dark';
    const primaryRgb = this.parseRgb(branding.primaryColor);
    const primaryForeground = this.bestForeground(branding.primaryColor);

    this.current.set(branding);
    root.dataset['theme'] = branding.themeMode;
    root.style.setProperty('--ss-primary', branding.primaryColor);
    root.style.setProperty('--ss-primary-contrast', primaryForeground);
    root.style.setProperty('--ss-secondary', branding.secondaryColor);
    root.style.setProperty('--ss-accent', branding.accentColor);
    root.style.setProperty(
      '--ss-background',
      darkMode ? this.mix(branding.backgroundColor, DARK_BACKGROUND, 0.9) : branding.backgroundColor,
    );
    root.style.setProperty(
      '--ss-header',
      darkMode ? this.mix(branding.headerColor, DARK_BACKGROUND, 0.88) : branding.headerColor,
    );
    root.style.setProperty(
      '--ss-sidebar',
      darkMode ? this.mix(branding.sidebarColor, DARK_BACKGROUND, 0.86) : branding.sidebarColor,
    );
    root.style.setProperty('--ss-ink', darkMode ? '#f5f7fc' : '#1b2435');
    root.style.setProperty('--ss-muted', darkMode ? '#b6c0d1' : '#66728a');
    root.style.setProperty('--ion-color-primary', branding.primaryColor);
    root.style.setProperty('--ion-color-primary-rgb', primaryRgb.join(', '));
    root.style.setProperty('--ion-color-primary-contrast', primaryForeground);
    root.style.setProperty('--ion-color-primary-contrast-rgb', this.parseRgb(primaryForeground).join(', '));
    root.style.setProperty('--ion-color-primary-shade', this.scale(primaryRgb, 0.9));
    root.style.setProperty('--ion-color-primary-tint', this.mix(branding.primaryColor, '#ffffff', 0.1));
    root.style.colorScheme = branding.themeMode;
    this.document.title = branding.browserTitle;
    if (branding.faviconUrl) {
      let icon = this.document.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!icon) {
        icon = this.document.createElement('link');
        icon.rel = 'icon';
        this.document.head.append(icon);
      }
      icon.href = branding.faviconUrl;
    }
  }

  private normalize(input: Partial<TenantBranding>): TenantBranding {
    const fallback = DEFAULT_TENANT_BRANDING;
    const cleanText = (value: unknown, defaultValue: string): string => {
      if (typeof value !== 'string') return defaultValue;
      const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 100);
      return cleaned || defaultValue;
    };
    const cleanColor = (value: unknown, defaultValue: string): string =>
      typeof value === 'string' && HEX_COLOR.test(value) ? value.toLowerCase() : defaultValue;
    const cleanAssetUrl = (value: unknown): string | null => {
      if (typeof value !== 'string') return null;
      try {
        const url = new URL(value, this.document.baseURI);
        return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
      } catch {
        return null;
      }
    };
    const themeMode: ThemeMode = input.themeMode === 'dark' ? 'dark' : 'light';

    return {
      schoolName: cleanText(input.schoolName, fallback.schoolName),
      browserTitle: cleanText(input.browserTitle, fallback.browserTitle),
      logoUrl: cleanAssetUrl(input.logoUrl),
      faviconUrl: cleanAssetUrl(input.faviconUrl),
      primaryColor: cleanColor(input.primaryColor, fallback.primaryColor),
      secondaryColor: cleanColor(input.secondaryColor, fallback.secondaryColor),
      accentColor: cleanColor(input.accentColor, fallback.accentColor),
      backgroundColor: cleanColor(input.backgroundColor, fallback.backgroundColor),
      headerColor: cleanColor(input.headerColor, fallback.headerColor),
      sidebarColor: cleanColor(input.sidebarColor, fallback.sidebarColor),
      themeMode,
      defaultLanguage: input.defaultLanguage === 'hi' ? 'hi' : 'en',
    };
  }

  private parseRgb(hex: string): [number, number, number] {
    return [1, 3, 5].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16)) as [
      number,
      number,
      number,
    ];
  }

  private bestForeground(hex: string): string {
    const [red, green, blue] = this.parseRgb(hex).map((channel) => {
      const normalized = channel / 255;
      return normalized <= 0.04045
        ? normalized / 12.92
        : ((normalized + 0.055) / 1.055) ** 2.4;
    });
    const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    const whiteContrast = 1.05 / (luminance + 0.05);
    const blackContrast = (luminance + 0.05) / 0.05;
    return whiteContrast >= blackContrast ? '#ffffff' : '#111827';
  }

  private scale(rgb: [number, number, number], factor: number): string {
    return `#${rgb.map((channel) => Math.round(channel * factor).toString(16).padStart(2, '0')).join('')}`;
  }

  private mix(color: string, target: string, targetWeight: number): string {
    const sourceRgb = this.parseRgb(color);
    const targetRgb = this.parseRgb(target);
    const mixed = sourceRgb.map((channel, index) =>
      Math.round(channel * (1 - targetWeight) + targetRgb[index] * targetWeight),
    );
    return `#${mixed.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
  }
}

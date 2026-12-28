import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { SessionService } from '../../../core/auth/session.service';
import { LanguageService } from '../../../core/i18n/language.service';
import { reflectComponentType, signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { PlatformShell } from './platform-shell';

describe('PlatformShell', () => {
  it('is registered as a standalone Angular component', () => {
    expect(reflectComponentType(PlatformShell)?.isStandalone).toBe(true);
  });
});

describe('Platform account actions', () => {
  it.each(['SUPER_ADMIN', 'PLATFORM_SUPPORT', 'PLATFORM_BILLING'])(
    'keeps account controls in the header for %s',
    (role) => {
      TestBed.configureTestingModule({
        imports: [PlatformShell],
        providers: [
          provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
          { provide: LanguageService, useValue: { currentLanguage: signal('en') } },
          { provide: SessionService, useValue: { platformRole: signal(role), platformHome: signal('/platform/dashboard') } },
        ],
      });
      const fixture = TestBed.createComponent(PlatformShell);
      fixture.detectChanges();
      const host: HTMLElement = fixture.nativeElement;
      expect(host.querySelector('aside a[href="/platform/settings"], aside .sign-out')).toBeNull();
      const trigger = host.querySelector<HTMLButtonElement>('.identity');
      // Angular cancels the browser's default focus action if a listener returns false.
      const field = document.createElement('select');
      host.append(field);
      const press = () => field.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
      expect(press()).toBe(true);
      expect(field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))).toBe(true);
      trigger?.click();
      fixture.detectChanges();
      expect(press()).toBe(true);
      fixture.detectChanges();
      expect(host.querySelector('.account-menu')).toBeNull();
      trigger?.click();
      fixture.detectChanges();
      expect(trigger?.getAttribute('aria-expanded')).toBe('true');
      expect(host.querySelector('.account-menu button')?.textContent).toContain('Sign out');
      expect(!!host.querySelector('.account-menu a[href="/platform/settings"]')).toBe(role === 'SUPER_ADMIN');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      fixture.detectChanges();
      expect(host.querySelector('.account-menu')).toBeNull();
    },
  );
});

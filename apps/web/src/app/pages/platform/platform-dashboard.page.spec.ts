import { LanguageService } from '../../core/i18n/language.service';
import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { NEVER } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PlatformDashboardPage } from './platform-dashboard.page';

describe('PlatformDashboardPage', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('ends the initial overview loading state when the dashboard API does not respond', async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({
      imports: [PlatformDashboardPage],
      providers: [
        provideRouter([]),
        { provide: HttpClient, useValue: { get: vi.fn(() => NEVER) } },
        { provide: LanguageService, useValue: { currentLanguage: () => 'en' } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(PlatformDashboardPage);
    const dashboard = fixture.componentInstance;
    const loading = dashboard.load();

    await vi.advanceTimersByTimeAsync(8_000);
    await loading;

    expect(dashboard.data()).toBeNull();
    expect(dashboard.busy()).toBe(false);
    expect(dashboard.failure()).toContain('did not respond within 8 seconds');
    fixture.destroy();
  });
});

import { LanguageService } from '../../../core/i18n/language.service';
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
    fixture.detectChanges();

    await vi.advanceTimersByTimeAsync(8_000);
    fixture.detectChanges();

    expect(dashboard.data()).toBeNull();
    expect(dashboard.busy()).toBe(false);
    expect(dashboard.failure()).toContain('did not respond within 8 seconds');
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('Retry');
    expect(fixture.nativeElement.querySelectorAll('.kpis a')).toHaveLength(6);
    expect(fixture.nativeElement.querySelector('.kpis strong').textContent.trim()).toBe('\u2014');
    fixture.destroy();
  });
});

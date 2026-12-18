import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { expect, it } from 'vitest';
import { ComingSoon } from './coming-soon';

it('updates branding, language and login without keeping the previous school logo', () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const view = TestBed.createComponent(ComingSoon);
  view.componentRef.setInput('school', { schoolName: 'First', logoUrl: '/logo.png', defaultLanguage: 'en' });
  view.detectChanges();
  expect(view.nativeElement.textContent).toContain('Website Coming Soon');
  expect(view.nativeElement.querySelector('img')).toBeTruthy();
  view.componentRef.setInput('school', { schoolName: 'Second', logoUrl: null, defaultLanguage: 'hi' });
  view.detectChanges();
  expect(view.nativeElement.textContent).toContain('Second');
  expect(view.nativeElement.textContent).toContain('वेबसाइट जल्द ही उपलब्ध होगी');
  expect(view.nativeElement.querySelector('img')).toBeNull();
  expect(view.nativeElement.querySelector('a').getAttribute('href')).toBe('/login');
});

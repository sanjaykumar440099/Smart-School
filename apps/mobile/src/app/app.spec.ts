import { TestBed } from '@angular/core/testing';
import { provideIonicAngular } from '@ionic/angular';
import { provideRouter } from '@angular/router';
import { it, expect } from 'vitest';
import { MobileApp } from './app';
it('mounts the mobile route outlet', () => {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideIonicAngular()] });
  const fixture = TestBed.createComponent(MobileApp);
  fixture.detectChanges();
  expect(fixture.nativeElement.querySelector('ion-router-outlet')).toBeTruthy();
});

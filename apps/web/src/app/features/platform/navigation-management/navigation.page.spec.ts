import { describe, it, expect } from 'vitest';
import { reflectComponentType } from '@angular/core';
import { NavigationPage } from './navigation.page';
import { routes } from './navigation-management.routes';
describe('Navigation workspace', () => {
  it('loads the workspace lazily', () => {
    expect(routes[1].loadComponent).toBeDefined();
    expect(routes[0].redirectTo).toBe('dashboard');
  });
  it('uses a standalone workspace', () =>
    expect(reflectComponentType(NavigationPage)?.isStandalone).toBe(true));
});

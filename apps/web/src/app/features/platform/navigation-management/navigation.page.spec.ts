import { describe, it, expect } from 'vitest';
import { reflectComponentType } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { NavigationService } from './services/navigation.service';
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

it('distinguishes globally active menus from access for the selected school and role', async () => {
  const menus = ['dashboard', 'examinations', 'website.dashboard'].map(key => ({
    key, label: key, hindi: key, module: key.split('.')[0], parent: '', route: key,
    type: 'ROUTE', enabled: true, archived: false, overrides: {}, plans: [],
  }));
  const data = {
    revision: 1, menus, policy: { plans: {}, schools: {} }, plans: [], modules: [], routes: [{ key:'examinations', module:'examinations', permission:'school:exams:read' }],
    schools: [{ id: 'school', name: 'Demo', slug: 'demo', modules: [{ moduleCode: 'examinations', enabled: true }] }],
    roles: [{ id: 'role', code: 'SCHOOL_ADMIN', schoolId: 'school' }],
  };
  TestBed.configureTestingModule({
    imports: [NavigationPage],
    providers: [
      provideRouter([]),
      { provide: ActivatedRoute, useValue: { params: of({tab: 'schools'}), snapshot: {queryParams: {school:'school'}} } },
      { provide: NavigationService, useValue: {
        load: async () => data,
        preview: async () => ({
          modules: ['examinations','website'], tree: [{...menus[2],children:[]}],
          hidden: {dashboard:'Module unavailable or subscription inactive',examinations:'Missing school:exams:read'},
        }),
      }},
    ],
  });
  const fixture = TestBed.createComponent(NavigationPage);
  await fixture.whenStable();
  fixture.detectChanges();
  const element: HTMLElement = fixture.nativeElement;
  expect(element.querySelectorAll('td button.on')).toHaveLength(3);
  const cells = element.querySelectorAll('.school-access');
  expect(cells[0].textContent).toContain('Module not assigned: dashboard');
  expect(cells[1].textContent).toContain('Missing school:exams:read');
  expect(cells[2].textContent).toContain('Visible');
  expect(element.textContent).toContain('Enable dashboard');
  expect(element.textContent).toContain('Repair access for examinations');
  const page = fixture.componentInstance;
  page.menus.push({ ...page.menus[0], key: 'old.dashboard', archived: true });
  expect(page.rows().map(row => row.m.key)).not.toContain('old.dashboard');
  page.status = 'Archived';
  expect(page.rows().map(row => row.m.key)).toEqual(['old.dashboard']);
  page.status = '';
  fixture.componentInstance.simulation = 'different-plan';
  expect(fixture.componentInstance.menuFixes().size).toBe(0);
  fixture.componentInstance.simulation = '';
  fixture.componentInstance.role = 'another-role';
  expect(fixture.componentInstance.menuFixes().size).toBe(0);
});

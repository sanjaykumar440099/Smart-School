import type { Routes } from '@angular/router';
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: ':tab', loadComponent: () => import('./navigation.page').then((m) => m.NavigationPage) },
];

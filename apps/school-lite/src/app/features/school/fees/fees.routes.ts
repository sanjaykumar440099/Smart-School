import { Routes } from '@angular/router';
import { FeeShell } from './shell/shell';
export const feesRoutes: Routes = [
  { path: '', redirectTo: 'collection', pathMatch: 'full' },
  ...['setup', 'discount', 'collection', 'records', 'reports'].map((fee) => ({
    path: fee,
    component: FeeShell,
    data: { fee },
  })),
  {
    path: 'legacy',
    loadComponent: () => import('./fees.page').then((m) => m.FeesPage),
  },
];

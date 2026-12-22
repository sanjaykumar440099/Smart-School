import { Routes } from '@angular/router';
import { SchoolTransportPage } from './transport.page';
export const transportRoutes: Routes = [
  { path: '', redirectTo: 'vehicles', pathMatch: 'full' },
  ...['vehicles', 'drivers', 'routes', 'students'].map((path) => ({
    path,
    component: SchoolTransportPage,
    data: { tool: path },
  })),
  { path: '**', redirectTo: 'vehicles' },
];

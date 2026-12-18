import { Routes } from '@angular/router';
export const routes: Routes = [
  { path: '', loadComponent: () => import('./layout-editor/editor').then((m) => m.Builder) },
];

import { Routes } from '@angular/router';
export const timetableRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/my-timetable/my-timetable.page').then((m) => m.MyTimetablePage),
  },
];

import { Routes } from '@angular/router';
import { mobileRoleGuard } from './core/mobile-session.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/login.page').then((page) => page.MobileLoginPage),
  },
  {
    path: 'parent',
    canActivate: [mobileRoleGuard],
    data: { roles: ['PARENT'] },
    loadComponent: () =>
      import('../../../web/src/app/features/parent/pages/parent-portal.page').then(
        (page) => page.ParentPortalPage,
      ),
  },
  {
    path:'bus',canActivate:[mobileRoleGuard],data:{roles:['DRIVER','HELPER']},
    loadComponent:()=>import('./pages/crew.page').then(p=>p.CrewPage)
  },
  {
    path: 'teacher',
    canActivate: [mobileRoleGuard],
    data: { roles: ['TEACHER'] },
    loadChildren: () => import('./features/teacher/teacher.routes').then((m) => m.teacherRoutes),
  },
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { path: '**', redirectTo: 'login' },
];

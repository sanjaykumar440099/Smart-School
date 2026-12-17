import { Routes } from '@angular/router';
import { mobileRoleGuard } from '../../core/mobile-session.guard';
export const teacherRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./shell/shell.page').then((m) => m.ShellPage),
    data: { roles: ['TEACHER'] },
    canActivateChild: [(route, state) => mobileRoleGuard(route.pathFromRoot.find(r=>r.data['roles']?.includes('TEACHER'))??route.parent!, state)],
    children: [
 {path:'timetable',loadChildren:()=>import('./timetable/timetable.routes').then(m=>m.timetableRoutes)},
      { path: '', loadComponent: () => import('./dashboard/dashboard.page').then((m) => m.DashboardPage) },
      { path: 'classes', loadComponent: () => import('./classes/classes.page').then((m) => m.ClassesPage) },
      {
        path: 'students',
        data: { students: true },
        loadComponent: () => import('./attendance/attendance.page').then((m) => m.AttendancePage),
      },
      {
        path: 'attendance',
        loadComponent: () => import('./attendance/attendance.page').then((m) => m.AttendancePage),
      },
      {
        path: 'homework',
        loadComponent: () => import('./homework/homework.page').then((m) => m.HomeworkPage),
      },
      {
        path: 'examinations',
        loadComponent: () => import('./examinations/examinations.page').then((m) => m.ExaminationsPage),
      },
      {
        path: 'notifications',
        loadComponent: () => import('./notifications/notifications.page').then((m) => m.NotificationsPage),
      },
      {
        path: 'settings',
        loadComponent: () => import('./settings/settings.page').then((m) => m.SettingsPage),
      },
    ],
  },
];

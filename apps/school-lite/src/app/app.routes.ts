import { Routes } from '@angular/router';
import { schoolAdminGuard } from './core/auth/school-admin.guard';

export const routes: Routes = [
  {path:'p/:slug',loadChildren:()=>import('./features/public-website/public-website.routes').then(m=>m.publicRoutes)},
  {path:'',pathMatch:'full',loadChildren:()=>import('./features/public-website/public-website.routes').then(m=>m.publicRoutes)},
  { path: 'login', loadComponent: () => import('./features/auth/pages/school-login.page').then(m => m.SchoolLoginPage) },
  { path: 'school', canActivate: [schoolAdminGuard], canActivateChild: [schoolAdminGuard],
    loadComponent: () => import('./layout/school-shell/school-shell.component').then(m => m.SchoolShell),
    children: [
    { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
    {path:'website',loadChildren:()=>import('./features/website-management/website-management.routes').then(m=>m.websiteRoutes)},
    {path:'timetable',loadChildren:()=>import('./features/school/timetable/timetable.routes').then(m=>m.routes)},
    { path: 'dashboard', loadComponent: () => import('./features/overview/overview.page').then(m => m.OverviewPage) },
    { path: 'analytics', loadComponent: () => import('./features/school/analytics/analytics.page').then(m => m.SchoolAnalyticsPage) },
    { path: 'attendance', loadComponent: () => import('./features/school/attendance/attendance.page').then(m => m.AttendancePage) },
    { path: 'billing', loadComponent: () => import('./features/school/billing/school-billing.page').then(m => m.SchoolBillingPage) },
    { path: 'academics/academic-years', loadComponent: () => import('./features/school/academics/academic-years/academic-years.page').then(m => m.AcademicYearsPage) },
    { path: 'communications', loadComponent: () => import('./features/school/communications/communications.page').then(m => m.SchoolCommunicationsPage) },
    { path: 'settings', loadComponent: () => import('./features/school/settings/school-settings.page').then(m => m.SchoolSettingsPage) },
    { path: 'examinations', loadComponent: () => import('./features/school/examinations/examinations.page').then(m => m.ExaminationsPage) },
    { path: 'fees', loadComponent: () => import('./features/school/fees/fees.page').then(m => m.FeesPage) },
    { path: 'inventory', loadComponent: () => import('./features/school/inventory/inventory.page').then(m => m.SchoolInventoryPage) },
    { path: 'learning', loadComponent: () => import('./features/school/learning/learning.page').then(m => m.LearningPage) },
    { path: 'library', loadComponent: () => import('./features/school/library/library.page').then(m => m.SchoolLibraryPage) },
    { path: 'staff', loadComponent: () => import('./features/school/staff/staff.page').then(m => m.StaffPage) },
    { path: 'students/:studentId/id-card', loadComponent: () => import('./features/school/students/id-card/student-id-card.page').then(m => m.StudentIdCardPage) },
    { path: 'students/new', data: { admission: true }, loadComponent: () => import('./features/school/students/students.page').then(m => m.StudentsPage) },
    { path: 'students', loadComponent: () => import('./features/school/students/students.page').then(m => m.StudentsPage) },
    { path: 'transport', loadComponent: () => import('./features/school/transport/transport.page').then(m => m.SchoolTransportPage) },
    ],
  },
  { path: '**', redirectTo: '' },
];

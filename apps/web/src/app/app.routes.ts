import { Routes } from '@angular/router';
import { sessionGuard } from './core/auth/session.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./features/auth/pages/school-login.page').then((page) => page.SchoolLoginPage),
  },
  {
    path: 'platform/login',
    loadComponent: () => import('./features/auth/pages/platform-login.page').then((page) => page.PlatformLoginPage),
  },
  {
    path: 'school/dashboard',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/dashboard/school-dashboard.page').then((page) => page.SchoolDashboardPage),
  },
  {
    path: 'school/students',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/students/students.page').then((page) => page.StudentsPage),
  },
  {
    path: 'school/staff',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/staff/staff.page').then((page) => page.StaffPage),
  },
  {
    path: 'school/attendance',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/attendance/attendance.page').then((page) => page.AttendancePage),
  },
  {
    path: 'school/fees',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/fees/fees.page').then((page) => page.FeesPage),
  },
  {
    path: 'school/examinations',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/examinations/examinations.page').then((page) => page.ExaminationsPage),
  },
  {
    path: 'school/learning',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/learning/learning.page').then((page) => page.LearningPage),
  },
  {
    path: 'school/portal',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/parent/pages/parent-portal.page').then((page) => page.ParentPortalPage),
  },
  {
    path: 'school/communications',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/communications/communications.page').then((page) => page.SchoolCommunicationsPage),
  },
  {
    path: 'school/transport',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/transport/transport.page').then((page) => page.SchoolTransportPage),
  },
  {
    path: 'school/library',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/library/library.page').then((page) => page.SchoolLibraryPage),
  },
  {
    path: 'school/inventory',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/inventory/inventory.page').then((page) => page.SchoolInventoryPage),
  },
  {
    path: 'platform',
    loadComponent: () => import('./features/platform/layout/platform-shell').then(m => m.PlatformShell),
    children: [
      {path:'navigation',canActivate:[sessionGuard],data:{sessionKind:'platform'},loadChildren:()=>import('./features/platform/navigation-management/navigation-management.routes').then(m=>m.routes)},
      {path:'website-builder',canActivate:[sessionGuard],data:{sessionKind:'platform'},loadChildren:()=>import('./features/platform/website-builder/website-builder.routes').then(m=>m.routes)},
      ...['transport','parents','notifications','support','search'].map(mode=>({
        path:mode, canActivate:[sessionGuard],data:{sessionKind:'platform',mode},
        loadComponent:()=>import('./features/platform/operations/platform-operations.page').then(m=>m.PlatformOperationsPage),
      })),
      {
        path: 'schools/register',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./features/platform/schools/platform-school-registration.page').then((page) => page.PlatformSchoolRegistrationPage),
      },
      {
        path: 'schools',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'schools' },
        loadComponent: () => import('./features/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'users',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'users' },
        loadComponent: () => import('./features/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'audit',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'audit' },
        loadComponent: () => import('./features/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'health',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'health' },
        loadComponent: () => import('./features/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'settings',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'settings' },
        loadComponent: () => import('./features/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'finance/subscription-invoices',
        canActivate: [sessionGuard], data: { sessionKind: 'platform' },
        loadComponent: () => import('./features/platform/console/subscription-invoices').then(m => m.SubscriptionInvoices),
      },
      {
        path: 'finance/ledger',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./features/platform/console/ledger-report').then(m => m.LedgerReport),
      },
      {
        path: 'finance',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'finance' },
        loadComponent: () => import('./features/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'schools/:id',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./features/platform/console/school-workspace').then(m => m.SchoolWorkspace),
      },
      {
        path: 'dashboard',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./features/platform/dashboard/platform-dashboard.page').then((page) => page.PlatformDashboardPage),
      },
      {
        path: 'billing',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./features/platform/billing/platform-billing.page').then((page) => page.PlatformBillingPage),
      },
    ],
  },
  {
    path: 'school/billing',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/billing/school-billing.page').then((page) => page.SchoolBillingPage),
  },
  {
    path: 'school/analytics',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./features/school/analytics/analytics.page').then((page) => page.SchoolAnalyticsPage),
  },
  {path:'website/:school',canActivate:[route=>{
    const slug=route.paramMap.get('school')??'';
    if(location.hostname==='localhost'&&/^[a-z0-9-]{1,63}$/.test(slug))location.replace(location.protocol+'//'+slug+'.localhost:'+location.port+'/');
    return false;
  }],loadChildren:()=>import('./features/public-website/public-website.routes').then(m=>m.publicRoutes)},
  {path:'results',loadChildren:()=>import('./features/public-website/public-website.routes').then(m=>m.publicRoutes)},
  {path:'verify-result/:token',loadChildren:()=>import('./features/public-website/public-website.routes').then(m=>m.publicRoutes)},
  {path:'p/:slug',loadChildren:()=>import('./features/public-website/public-website.routes').then(m=>m.publicRoutes)},
  {path:'',pathMatch:'full',loadChildren:()=>import('./features/public-website/public-website.routes').then(m=>m.publicRoutes)},
  { path: '**', redirectTo: '' },
];

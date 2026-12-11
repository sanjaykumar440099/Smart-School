import { Routes } from '@angular/router';
import { sessionGuard } from './core/auth/session.guard';

export const routes: Routes = [
  {
    path: 'login',
    loadComponent: () => import('./pages/auth/school-login.page').then((page) => page.SchoolLoginPage),
  },
  {
    path: 'platform/login',
    loadComponent: () => import('./pages/auth/platform-login.page').then((page) => page.PlatformLoginPage),
  },
  {
    path: 'school/dashboard',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/school-dashboard.page').then((page) => page.SchoolDashboardPage),
  },
  {
    path: 'school/students',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/students.page').then((page) => page.StudentsPage),
  },
  {
    path: 'school/staff',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/staff.page').then((page) => page.StaffPage),
  },
  {
    path: 'school/attendance',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/attendance.page').then((page) => page.AttendancePage),
  },
  {
    path: 'school/fees',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/fees.page').then((page) => page.FeesPage),
  },
  {
    path: 'school/examinations',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/examinations.page').then((page) => page.ExaminationsPage),
  },
  {
    path: 'school/learning',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/learning.page').then((page) => page.LearningPage),
  },
  {
    path: 'school/portal',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/parent/parent-portal.page').then((page) => page.ParentPortalPage),
  },
  {
    path: 'school/communications',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/communications.page').then((page) => page.SchoolCommunicationsPage),
  },
  {
    path: 'school/transport',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/transport.page').then((page) => page.SchoolTransportPage),
  },
  {
    path: 'school/library',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/library.page').then((page) => page.SchoolLibraryPage),
  },
  {
    path: 'school/inventory',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/inventory.page').then((page) => page.SchoolInventoryPage),
  },
  {
    path: 'platform',
    loadComponent: () => import('./pages/platform/platform-shell').then(m => m.PlatformShell),
    children: [
      ...['transport','parents','notifications','support','search'].map(mode=>({
        path:mode, canActivate:[sessionGuard],data:{sessionKind:'platform',mode},
        loadComponent:()=>import('./pages/platform/platform-operations.page').then(m=>m.PlatformOperationsPage),
      })),
      {
        path: 'schools/register',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./pages/platform/platform-school-registration.page').then((page) => page.PlatformSchoolRegistrationPage),
      },
      {
        path: 'schools',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'schools' },
        loadComponent: () => import('./pages/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'users',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'users' },
        loadComponent: () => import('./pages/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'audit',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'audit' },
        loadComponent: () => import('./pages/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'health',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'health' },
        loadComponent: () => import('./pages/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'settings',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'settings' },
        loadComponent: () => import('./pages/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'finance/subscription-invoices',
        canActivate: [sessionGuard], data: { sessionKind: 'platform' },
        loadComponent: () => import('./pages/platform/console/subscription-invoices').then(m => m.SubscriptionInvoices),
      },
      {
        path: 'finance/ledger',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./pages/platform/console/ledger-report').then(m => m.LedgerReport),
      },
      {
        path: 'finance',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform', area: 'finance' },
        loadComponent: () => import('./pages/platform/console/console-index').then(m => m.ConsoleIndex),
      },
      {
        path: 'schools/:id',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./pages/platform/console/school-workspace').then(m => m.SchoolWorkspace),
      },
      {
        path: 'dashboard',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./pages/platform/platform-dashboard.page').then((page) => page.PlatformDashboardPage),
      },
      {
        path: 'billing',
        canActivate: [sessionGuard],
        data: { sessionKind: 'platform' },
        loadComponent: () => import('./pages/platform/platform-billing.page').then((page) => page.PlatformBillingPage),
      },
    ],
  },
  {
    path: 'school/billing',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/school-billing.page').then((page) => page.SchoolBillingPage),
  },
  {
    path: 'school/analytics',
    canActivate: [sessionGuard],
    data: { sessionKind: 'school' },
    loadComponent: () => import('./pages/school/analytics.page').then((page) => page.SchoolAnalyticsPage),
  },
  {
    path: '',
    loadComponent: () =>
      import('./pages/welcome/welcome.page').then((page) => page.WelcomePage),
  },
  { path: '**', redirectTo: '' },
];

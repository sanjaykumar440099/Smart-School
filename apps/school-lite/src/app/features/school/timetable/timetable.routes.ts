import { Routes } from '@angular/router';
export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/workspace/workspace.page').then((m) => m.WorkspacePage),
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'daily-routine' },
      ...['daily-routine', 'manage-periods'].map((path) => ({
        path,
        loadComponent: () =>
          import('./pages/daily-routine/daily-routine.page').then((m) => m.DailyRoutinePage),
      })),
      ...['class-timetable', 'assign-teachers', 'reports'].map((path) => ({
        path,
        loadComponent: () =>
          import('./pages/class-timetable/class-timetable.page').then((m) => m.ClassTimetablePage),
      })),
      ...['teacher-timetable', 'teacher-availability', 'teacher-workload', 'substitute-teachers'].map(
        (path) => ({
          path,
          loadComponent: () =>
            import('./pages/teacher-timetable/teacher-timetable.page').then((m) => m.TeacherTimetablePage),
        }),
      ),
    ],
  },
];

# Teacher mobile module

The Ionic mobile app shares school authentication and branding with Angular web. The school session determines the landing route. Parents retain their existing portal. Teachers enter /teacher, where a lazy shell provides TeacherStore and TeacherApi for the session. An assignment is an academic year, section and subject. The teacher's email must identify one active teaching staff member.

An empty assignment list means the admin must configure the academic year, class, section, subjects and teaching allocations. Green Valley had no current academic year or mappings during inspection. Its live records were left alone. Maple Grove Demo School is the populated local example.

## Implementation status

| Module | UI | API | Database | English | Hindi | E2E | Status |
|---|---|---|---|---|---|---|---|
| Login, refresh, role guard, logout | Yes | Yes | Yes | Yes | Yes | Browser | Working |
| Dashboard and classes | Yes | Yes | Yes | Yes | Yes | Browser | Working |
| Students and attendance by date | Yes | Yes | Yes | Yes | Yes | Browser | Roster details only |
| Homework, assignments, publication and feedback | Yes | Yes | Yes | Yes | Yes | Homework | Assignment uses same form |
| Exam schedule and marks | Yes | Yes | Yes | Yes | Yes | Browser | Open exams only |
| Notifications, announcements, events, materials | Yes | Yes | Yes | Yes | Yes | Browser | Read only |
| Profile display name and preferences | Yes | Yes | Yes | Yes | Yes | Browser | Working |
| Password change | Yes | Yes | Yes | Yes | Yes | Partial | First login covered by API tests |
| Weekly timetable and employee leave | No | No | No | — | — | — | Missing domain models |
| Full historical performance transcript | No | No | Partial | — | — | — | Teacher read contract missing |

## Files

- apps/mobile/src/app/features/teacher contains routes, API, typed models, signal store and shell, dashboard, classes, attendance, homework, examinations, notifications and settings page folders. Each page has a TypeScript class, HTML, SCSS and spec. The students route reuses the attendance roster in read-only mode. Assignments share the homework editor. Profile and preferences share settings.
- apps/mobile/src/app/pages/login.page.* contains the common role-aware login and temporary password flow. The old inline teacher.page.ts was removed. app.ts, app.html, app.scss, app.config.ts and app.routes.ts bootstrap the application.
- apps/mobile/src/app/core/services contains the locale and native tenant services. Shared web SessionService and TenantConfigService provide token refresh and branding. Browser sessions use sessionStorage. Native tokens are memory-only. Preferences stores language, theme and school host.
- apps/mobile/src/theme, assets/i18n, environments, Android and iOS platform folders, angular.json, package.json, tsconfigs, ESLint config, pnpm-lock.yaml and e2e/teacher.mjs provide styling, packaging and tests.
- apps/api/src/teacher-portal contains controller, service and profile DTO. apps/api/src/auth contains authenticated password change and validation. main.ts allows the native WebView origins. apps/api/scripts/seed-teacher-demo.mjs provisions demo records in an existing tenant.

## Constraints

The app uses the existing Angular services and Ionic alerts, skeletons and toast controllers. It uses reactive forms for homework creation and profile/password editing, with template-driven inputs for roster rows and login. Reusable UI is shared through the shell, styles and Ionic controls. There is no offline write queue. Refresh before retrying a write after a connection loss. User-provided translations are displayed when available. Changed passwords revoke refresh tokens. Already issued JWTs remain valid until expiry.


## Delivery inventory

Generated native projects are grouped under apps/mobile/android and apps/mobile/ios. M indicates modified, D indicates removed and ?? indicates newly created.

```text
 M apps/api/src/auth/auth.service.ts
 M apps/api/src/auth/dto/login.dto.ts
 M apps/api/src/auth/school-auth.controller.ts
 M apps/api/src/main.ts
 M apps/api/src/teacher-portal/teacher-portal.controller.ts
 M apps/api/src/teacher-portal/teacher-portal.service.ts
 M apps/mobile/angular.json
 M apps/mobile/package.json
 M apps/mobile/src/app/app.config.ts
 M apps/mobile/src/app/app.routes.ts
 M apps/mobile/src/app/app.ts
 M apps/mobile/src/app/pages/login.page.ts
 D apps/mobile/src/app/pages/teacher.page.ts
 M apps/mobile/src/styles.scss
 M apps/mobile/tsconfig.app.json
 M apps/web/src/app/core/auth/session.service.ts
 M apps/web/src/app/core/tenant/tenant-config.service.ts
 M pnpm-lock.yaml
?? apps/api/scripts/seed-teacher-demo.mjs
?? apps/api/src/teacher-portal/teacher-profile.dto.ts
?? apps/mobile/e2e/teacher-api.mjs
?? apps/mobile/e2e/teacher.mjs
?? apps/mobile/eslint.config.mjs
?? apps/mobile/src/app/app.html
?? apps/mobile/src/app/app.scss
?? apps/mobile/src/app/app.spec.ts
?? apps/mobile/src/app/core/services/locale.service.ts
?? apps/mobile/src/app/core/services/mobile-tenant.service.ts
?? apps/mobile/src/app/features/teacher/attendance/attendance.page.html
?? apps/mobile/src/app/features/teacher/attendance/attendance.page.scss
?? apps/mobile/src/app/features/teacher/attendance/attendance.page.spec.ts
?? apps/mobile/src/app/features/teacher/attendance/attendance.page.ts
?? apps/mobile/src/app/features/teacher/classes/classes.page.html
?? apps/mobile/src/app/features/teacher/classes/classes.page.scss
?? apps/mobile/src/app/features/teacher/classes/classes.page.spec.ts
?? apps/mobile/src/app/features/teacher/classes/classes.page.ts
?? apps/mobile/src/app/features/teacher/dashboard/dashboard.page.html
?? apps/mobile/src/app/features/teacher/dashboard/dashboard.page.scss
?? apps/mobile/src/app/features/teacher/dashboard/dashboard.page.spec.ts
?? apps/mobile/src/app/features/teacher/dashboard/dashboard.page.ts
?? apps/mobile/src/app/features/teacher/examinations/examinations.page.html
?? apps/mobile/src/app/features/teacher/examinations/examinations.page.scss
?? apps/mobile/src/app/features/teacher/examinations/examinations.page.spec.ts
?? apps/mobile/src/app/features/teacher/examinations/examinations.page.ts
?? apps/mobile/src/app/features/teacher/homework/homework.page.html
?? apps/mobile/src/app/features/teacher/homework/homework.page.scss
?? apps/mobile/src/app/features/teacher/homework/homework.page.spec.ts
?? apps/mobile/src/app/features/teacher/homework/homework.page.ts
?? apps/mobile/src/app/features/teacher/notifications/notifications.page.html
?? apps/mobile/src/app/features/teacher/notifications/notifications.page.scss
?? apps/mobile/src/app/features/teacher/notifications/notifications.page.spec.ts
?? apps/mobile/src/app/features/teacher/notifications/notifications.page.ts
?? apps/mobile/src/app/features/teacher/settings/settings.page.html
?? apps/mobile/src/app/features/teacher/settings/settings.page.scss
?? apps/mobile/src/app/features/teacher/settings/settings.page.spec.ts
?? apps/mobile/src/app/features/teacher/settings/settings.page.ts
?? apps/mobile/src/app/features/teacher/shell/shell.page.html
?? apps/mobile/src/app/features/teacher/shell/shell.page.scss
?? apps/mobile/src/app/features/teacher/shell/shell.page.spec.ts
?? apps/mobile/src/app/features/teacher/shell/shell.page.ts
?? apps/mobile/src/app/features/teacher/teacher-api.service.ts
?? apps/mobile/src/app/features/teacher/teacher-store.service.spec.ts
?? apps/mobile/src/app/features/teacher/teacher-store.service.ts
?? apps/mobile/src/app/features/teacher/teacher.models.ts
?? apps/mobile/src/app/features/teacher/teacher.routes.ts
?? apps/mobile/src/app/pages/login.page.html
?? apps/mobile/src/app/pages/login.page.scss
?? apps/mobile/src/app/pages/login.page.spec.ts
?? apps/mobile/src/assets/i18n/en.json
?? apps/mobile/src/assets/i18n/hi.json
?? apps/mobile/src/environments/environment.prod.ts
?? apps/mobile/src/theme/teacher.scss
?? apps/mobile/tsconfig.spec.json
?? docs/API_INTEGRATION.md
?? docs/DATABASE_SEED.md
?? docs/LOCALIZATION.md
?? docs/SETUP.md
?? docs/TEACHER_MODULE.md
?? docs/TEST_REPORT.md
?? docs/teacher-screens/android-dashboard.png
?? docs/teacher-screens/android.png
?? docs/teacher-screens/attendance.png
?? docs/teacher-screens/classes.png
?? docs/teacher-screens/dashboard.png
?? docs/teacher-screens/hindi.png
?? docs/teacher-screens/homework.png
?? docs/teacher-screens/marks.png
?? docs/teacher-screens/students.png
?? docs/teacher-screens/updates.png
```

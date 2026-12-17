# Teacher test report

Local verification on 16 December 2026. The browser suite used installed Chrome, Angular dev server, NestJS, and the Maple Grove demo PostgreSQL database. No teacher API responses were mocked.

## Toolchain

Angular 22.3.2, Ionic Angular 9.0.15, Capacitor 9.1.0, Preferences 9.0.2, TypeScript 6.0.3, RxJS 7.8.2, ngx-translate 18.1.0, Ionicons 8.1.1 and Playwright 1.66.0. Kept the workspace framework versions and matching native platforms. Installation reported peer warnings for @emnapi/core and @emnapi/runtime.

## Executed checks

| Check | Result |
|---|---|
| Mobile strict Angular build, ESLint | Passed. Production initial bundle 1.11 MB exceeded the 1 MB warning threshold, below 1.5 MB error. |
| Mobile tests | 19 passed across 11 files, covering page initialization, empty assignments, validation, retry, errors and duplicate write suppression. |
| API auth tests | 10 passed. API production TypeScript compile produced no diagnostics. Standalone all-source tsc also includes unrelated openbao-secret-store.spec.ts typing failures. |
| Live API | Passed cross-tenant denial, unassigned section denial, missing authentication, short and reused password rejection, successful change, refresh revocation and restoration of the fifth demo password. |
| Playwright auth | Passed unauthenticated route redirect, invalid and valid credentials, reload, forced expiry with real token rotation, offline banner and logout. |
| Dashboard | Passed count comparison for 4 sections, 4 subjects, 4 allocations and navigation. |
| Records | Passed class and student details, attendance save and edit with reload, draft creation, edit and deletion, publishing and feedback, marks update and reload, announcements, events, notifications, materials and display-name update. |
| Localization | English and Hindi have 128 matching keys. Language persisted on reload. Dark Hindi settings checked for overflow at 320×640, 412×915, 844×390 and 768×1024. Browser captures use 375×812. |
| Seed | Reran successfully. 3,000 attendance rows on 30 dates, zero duplicate student/date pairs. Test publication adds records outside the seed. |
| Native | Capacitor sync succeeded for both platforms. Gradle debug builds succeeded with deprecation warnings. The Small Phone emulator installed the APK, selected Maple Grove, signed in over adb reverse, and displayed 4 classes, 4 subjects and 4 allocations. No Xcode on this Windows machine. |

## Reproduce

Run the seed and start both services as described in SETUP.md. Use a dedicated local development database. The API suite temporarily rotates the fifth demo password and restores it. The browser suite writes attendance, marks, homework, feedback and display name for the first teacher.

```powershell
pnpm --filter @smart-school/mobile lint
pnpm --filter @smart-school/mobile test
pnpm --filter @smart-school/mobile build
pnpm --filter @smart-school/mobile exec cap sync
pnpm --filter @smart-school/api exec tsc --noEmit -p tsconfig.build.json
pnpm --filter @smart-school/api exec vitest run src/auth
node apps/mobile/e2e/teacher-api.mjs
node apps/mobile/e2e/teacher.mjs
```

## Evidence

[Dashboard](teacher-screens/dashboard.png) · [Classes](teacher-screens/classes.png) · [Students](teacher-screens/students.png) · [Attendance](teacher-screens/attendance.png) · [Homework](teacher-screens/homework.png) · [Marks](teacher-screens/marks.png) · [Updates](teacher-screens/updates.png) · [Hindi settings](teacher-screens/hindi.png) · [Android school selection](teacher-screens/android.png) ? [Android dashboard](teacher-screens/android-dashboard.png)

## Gaps

Physical devices, iOS, release signing, remote deployment, injected server faults, rapid repeated taps, pull gestures, every language/viewport combination, and password change through the settings UI have not been verified. The API password tests do not imply a browser UI test. No current weekly timetable or staff leave workflow was found. Historical performance is limited to available open examinations. See TEACHER_MODULE.md for the status table.


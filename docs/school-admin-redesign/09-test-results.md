# Local verification · 31 December 2026

| Check | Evidence |
|---|---|
| API build and Vitest | Passed, 160 tests in 27 files, baseline 158 |
| School-Lite build and tests | Passed, 83 tests in 54 files, baseline 79 |
| Workspace lint | Passed for projects with lint scripts. Existing no-base-to-string warning at apps/api/src/transport/reverse-address.spec.ts line 44 |
| PostgreSQL | Isolated service calls tested class and section creation, duplicate name, archive and restore, referenced deletion rejection, seat limit, prior names, locked year, overlap, rollover without enrolments, subject lifecycle, profile edit, stale update rejection, removing an extra subject while retaining the last class teacher assignment |
| Chrome | Created a class, section and subject. Opened and cancelled section editing. Selected an assigned teacher and saved a classroom. Checked previous-year read-only state and reload persistence. |
| Responsive | Classes page had zero horizontal document overflow at 1920, 1440, 1366, 1024, 768, 390 and 360 pixels |
| Migration checks | Both local comparisons matched. See 05. |

Chrome used the Angular development server with a synthetic session, menu and theme. Playwright intercepted requests and exercised the compiled Nest services against disposable PostgreSQL. This bypasses HTTP guards, DTO transformation and login. There was no authenticated end-to-end run against real school data. An initial concurrent build hit a file lock. Serial builds passed. A new drawer test exposed an early close call, corrected before the passing rerun.

## Screenshots

[Classes](screenshots/light-mode/classes.png) · [Dark](screenshots/dark-mode/classes.png) · [Hindi](screenshots/hindi/classes.png) · [Mobile](screenshots/mobile/classes.png) · [Mobile dark](screenshots/mobile/dark-classes.png) · [Section editor](screenshots/after/section-drawer.png) · [Subjects](screenshots/after/subjects.png) · [Teacher drawer](screenshots/after/teacher.png) · [Saved teacher](screenshots/after/assigned.png)

No baseline screenshots were captured. The two dedicated routes were absent at baseline.

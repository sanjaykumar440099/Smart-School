# Phase 2.2 — Academic Year Management

## Delivered

- Added the protected route `/school/academics/academic-years` in School Lite.
- Added a reference-style Academic Year Management page with breadcrumb, heading, summary cards, searchable/status-filtered table, local sorting, pagination, empty/loading/error states, and a responsive right-side create drawer.
- Added typed reactive-form validation for name, start date, end date, and the end-after-start rule.
- Status labels use the verified rules: current flag first, then upcoming by future start, previous by past end, and not current for an in-range non-current year.
- Added permission-aware create visibility. The create action is shown only when the school has the `admissions` module and `school:students:manage` permission.
- Added the Academics sidebar group with an Academic Years child item. The group is visible only when the school has admissions read access and automatically remains open on the active route.
- Added a shared academic-year cache/state to `SchoolDashboardService`. The shell selector and the Academic Year page now use the same school-scoped data.
- After a successful create, the page refreshes from the API and updates the shell selection when the new year is current.
- When a current year already exists, enabling the current toggle asks for confirmation before relying on the backend transaction that clears the old flag.
- Added English and Hindi translation keys for labels, validation messages, statuses, empty states, and API errors.

## Deliberate scope limits

The backend currently exposes only list and create operations for academic years. The page therefore does not show edit, delete, archive, or set-current buttons that would imply unsupported API operations. Setting `isCurrent` is available only while creating a record, matching the existing backend transaction.

## Files

- `apps/school-lite/src/app/features/school/academics/academic-years/academic-years.page.ts`
- `apps/school-lite/src/app/features/school/academics/academic-years/academic-years.page.html`
- `apps/school-lite/src/app/features/school/academics/academic-years/academic-years.page.scss`
- `apps/school-lite/src/app/features/school/academics/academic-years/academic-year.service.ts`
- `apps/school-lite/src/app/layout/school-shell/school-shell.component.*`
- `apps/school-lite/src/app/features/school/services/school-dashboard.service.ts`
- `apps/school-lite/src/app/app.routes.ts`

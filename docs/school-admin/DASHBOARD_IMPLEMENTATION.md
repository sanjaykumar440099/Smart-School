# School Admin Dashboard Implementation

## Scope

This phase updates only the School Lite shared shell and School Admin dashboard. It does not add or redesign admissions, student, fee, or other inner pages, and it does not change backend code.

## Delivered

- Responsive dashboard with tenant-colored welcome banner, pastel KPI cards, fee summary, today's attendance donut, real seven-day attendance bars, class/section strength, upcoming calendar events, notification timeline, and permission-aware shortcuts.
- Shared shell with compact desktop sidebar, mobile drawer, module and permission filtered navigation, translated search, academic-year selector, unread notification count, English/Hindi selector, account name/initials, and sign-out.
- Central tenant branding applies logo/name, title, favicon fallback, theme colors, generated pastel colors, dark/light mode, and allowlisted font family before rendering.
- Relative asset URLs resolve against the configured API origin. A failed school logo falls back to the school mark.
- The academic-year selector requests only a new year-specific fee summary. Dashboard-wide calls are shared and cached.
- Cached school/user dashboard, year and notification data is cleared when the authenticated tenant/user scope changes or signs out.

## Data rules

Counts and amounts come from existing API responses. Failed widgets show an unavailable or empty state. No comparison percentages, fee history, activity records, class capacity, gender breakdown, or GPS state are fabricated. Monthly fee collection is separated from academic-year collected/outstanding totals.

## Files

- `apps/school-lite/src/app/features/overview/overview.page.html`, `.ts`, `.scss`, `.spec.ts`
- `apps/school-lite/src/app/features/overview/services/school-overview.service.ts`
- `apps/school-lite/src/app/features/school/services/school-dashboard.service.ts`
- `apps/school-lite/src/app/layout/school-shell/school-shell.component.html`, `.ts`, `.scss`, `.spec.ts`
- `apps/school-lite/src/app/core/tenant/tenant-branding.model.ts`, `tenant-branding.service.ts`, `tenant-config.service.ts`
- `apps/school-lite/src/styles.scss`
- `apps/school-lite/public/assets/i18n/en.json` and `hi.json`

## Manual verification

1. Start PostgreSQL and the API, then run `pnpm dev:school-lite` from the repository root.
2. Open the tenant host, for example `http://green-valley-school.localhost:4300/school/dashboard`, and sign in with that school's admin account.
3. Verify school logo/name/theme/title, status, KPI data, academic-year selection, notification badge, and permission-filtered menu.
4. Change language and academic year; verify translated labels and year-specific fee totals.
5. Check desktop collapse, mobile drawer, and narrow viewport for horizontal overflow.
6. Use a school with no records for empty states; in a development environment, stop an endpoint to inspect the affected widget's unavailable state.
7. Sign in with a restricted school role to verify modules, permissions, and write shortcuts are hidden when unauthorized.

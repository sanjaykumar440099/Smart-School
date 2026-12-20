# Dashboard appearance

## How to use it

Open Appearance in the header beside the language selector. The icon shows the selected option. Choose Light Mode, Dark Mode or System Default. School users can also choose School Default to resume following the school's policy. The login screen has a separate guest choice. Changing language preserves appearance.

In **Super Admin → Schools → school workspace → Branding**, compare the two previews. Choose the school default and save branding. Clear **Allow user override** to enforce it. A locked school shows a disabled selector with a lock. An existing personal selection is retained so it can resume when the restriction is lifted. The Super Admin header controls the operator's own appearance separately.

## Audit and causes

The [pre-change inventory](theme-verification/color-audit.json) records 3,042 matches in 77 files. The first number for each path counts references, followed by distinct matched expressions. Counts include intentional artwork, fallback values and gradients. The previous tenant service set a root flag and some branding variables. Many nested surfaces still specified literal white or navy colors. Native controls, dialogs and third-party styles had separate color sources. The shared form button selector also constrained modal buttons to the search button width.

## Implementation

- Both applications use the Angular service and picker in `apps/web/src/app/core/theme/`, following the existing shared feedback import pattern. Application initializers connect the local session and language services. The two index files apply the last tab color before Angular loads. On first use the browser's color scheme is the fallback until the tenant and session are known.
- The service resolves enforcement, explicit user choice, school default and system mode. There was no independent platform-wide default field. System is the fallback for the platform. The service watches media changes and browser storage, cleans up listeners and fetches the authenticated preference after sign-in. Personal changes render immediately and roll back if saving fails. An open School Admin page rechecks policy on visibility changes and every 30 seconds while visible. There is no push connection.
- `packages/ui-styles/_erp-theme.scss` defines the surface, text, border, form, button, feedback, focus and shadow tokens. Both global stylesheets load it. Component SCSS uses themed values with light-mode fallbacks. Brand colors are read from tenant configuration and mixed into darker surfaces without rewriting the stored values. The CSS for printed output, native controls and SweetAlert is shared. Bootstrap and Bootstrap Icons are used. No Angular Material theme provider was needed.
- Navigation, billing, registration, school workspaces, dashboard charts, academic years, timetable, student and staff records, finance, communications, inventory, website tools and shared controls use the same palette. Chart styling is CSS-based and leaves datasets and filter state in place. Public routes do not receive the ERP attribute. Website previews retain a light canvas and their own site styles.
- The branding controls and previews live in `apps/web/src/app/features/platform/console/school-workspace.*`. The School Admin settings form submits the editable branding fields only. The school and platform shells and login components host the picker.

## API and storage

`apps/api/src/auth/theme.controller.ts` registers GET and PATCH under `/api/v1/preferences/platform/theme` and `/api/v1/preferences/school/theme`. PATCH accepts one preference of LIGHT, DARK, SYSTEM or DEFAULT. The controller uses the existing access guards. It derives identity and school from the authenticated request. No caller-supplied account identifier is used. A locked update returns the current effective policy without saving an override.

The API reuses SchoolBranding.themeMode and PlatformConfig JSON rows. The latter stores `appearance:platform:<user>`, `appearance:<school>:<user>` and `appearance-policy:<school>`. The school policy records default, locked, system or locked-system. SYSTEM preserves the existing two-value database enum. No migration, password, account or published layout changes are needed. Only the platform branding update can change enforcement. The verified public tenant configuration includes the policy flags for login. The school admin's own default update is ignored while locked.

The user cache is keyed by scope and account within the current origin. Only appearance choices and policy are cached by this feature. The server remains authoritative. Guest selection is local to the origin. Use the same hostname for tabs that should synchronize.

The [file inventory](theme-verification/files.txt) lists the implementation and verification sources. See the [verification report](THEME_TEST_REPORT.md) for results and limits.

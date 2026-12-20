# Appearance verification · 20 December 2026

The local run used Chrome via Playwright, the Super Admin portal on localhost port 4200, Green Valley School on green-valley-school.localhost port 4300 and the local API on port 3000. Only the navigation and actions available to these accounts were exercised.

[Open the side-by-side gallery](theme-verification/index.html) · [Super Admin findings](theme-verification/super-admin.json) · [School Admin findings](theme-verification/school-admin.json) · [Implementation and file inventory](THEME_IMPLEMENTATION.md)

## Browser results

The final route sweep recorded 220 checks across 24 distinct platform paths and 59 distinct school paths, including duplicate paths with different tabs, viewports and modes. All 88 platform and 132 school checks matched the requested root theme. The final logs contain zero reported page errors, failed visits, horizontal overflow flags, pale-surface flags, missing Bootstrap icon glyphs or contrast flags from the sampled elements. Two separate session runs also covered login, Hindi, print and persistence. The public-site isolation change after the sweep was checked separately.

| Module | Light | Dark | Mobile | Persistence |
|---|---|---|---|---|
| Super Admin | Pass | Pass | Dashboard | Reload, logout, login, tabs |
| School Admin | Pass | Pass | Dashboard | Reload, logout, login, tabs |
| Sidebar | Pass | Pass | Both drawers | Route changes |
| Header | Pass | Pass | Both widths | Route changes |
| Dashboard | Pass | Pass | 390 and 768 px | Both accounts |
| Branding | Pass | Pass | Not separately run | Saved and restored |
| Forms | Student and registration | Student and registration | Not separately run | Theme only |
| Tables | Pass | Pass | Not separately run | Theme only |
| Dropdowns | Profile and language | Profile and language | Profile | Language retained |
| Modals | Student form | Student form | Not separately run | Not applicable |
| Charts | Dashboard | Dashboard | Dashboard captures | No data edited |
| Navigation Management | Pass | Pass | Not separately run | Route changes |
| Website Builder | Editor and libraries | Editor and libraries | Not separately run | No layout writes |
| Login | Pass | Pass | Not separately run | Authenticated choice restored |

### Reproduction and evidence

- [Platform before](theme-verification/before-platform.png), [light](theme-verification/super-admin/light/dashboard.png) and [dark](theme-verification/super-admin/dark/dashboard.png).
- [School before](theme-verification/before-school.png), [light](theme-verification/school-admin/light/dashboard.png) and [dark](theme-verification/school-admin/dark/dashboard.png).
- [Branding preview](theme-verification/super-admin/dark/tab-Branding.png), [enforced appearance](theme-verification/enforced.png), [student form](theme-verification/school-admin/dark/student-form.png), [mobile drawer](theme-verification/mobile/dark/school-admin-drawer-390.png).
- [Editor light](theme-verification/super-admin/light/editor.png) and [editor dark](theme-verification/super-admin/dark/editor.png). In the live builder, 407 visible canvas elements had matching foreground, background, border and font values. No layout was published. The public site comparison also matched 407 elements for foreground, background and font under the two school defaults. [Public light](theme-verification/public-light.png) and [public dark](theme-verification/public-dark.png).
- The browser saved DARK, tested a personal light preference with overrides disabled, checked the locked selector and restored LIGHT with overrides allowed. Green Valley's six original color values and policy matched after restoration. A second school's branding comparison was unchanged. The authenticated selectors were returned to System for the platform and School Default for Green Valley.
- Both accounts passed system emulation, second-tab synchronization, reload, logout and re-login, Hindi switching, print-media captures, browser back and forward. The branding form rejected an empty title. The date and color controls were focused. No business form was submitted outside the branding and preference tests.

### Build and test results

| Check | Observed result |
|---|---|
| Workspace lint | Passed for all configured projects |
| TypeScript | Web, school-lite and API passed |
| Production builds | Web, school-lite and Nest API passed |
| API unit / integration | 109 / 2 passed |
| School Admin | 52 passed |
| Worker / mobile | 11 / 23 passed |
| Super Admin | 59 passed in 39 files |
| Playwright | 220 route and viewport checks passed, plus session and isolation checks |

The final total was **256 passing tests** across the listed suites. Three Vitest workers timed out on a repeat web run. The complete web suite passed when rerun with VITEST_MAX_WORKERS=1 and NG_BUILD_MAX_WORKERS=2. No test or assertion was removed.

### Test commands

Run from the repository root. The browser functions were exercised from an existing headed Playwright session. For a new run, set PLATFORM_EMAIL, PLATFORM_PASSWORD, SCHOOL_EMAIL, SCHOOL_PASSWORD and SCHOOL_ID for authorized local test accounts. Use HEADED=1 for a visible browser. The script changes personal test preferences and signs out then back in. The separate branding policy comparison was performed interactively.

```text
node scripts/theme-walkthrough.cjs
pnpm lint
pnpm -C apps/web exec tsc --noEmit -p tsconfig.app.json
pnpm -C apps/school-lite exec tsc --noEmit -p tsconfig.app.json
pnpm -C apps/api exec tsc --noEmit -p tsconfig.json
pnpm -C apps/web build --configuration production
pnpm -C apps/school-lite build --configuration production
pnpm -C apps/api build
pnpm -C apps/web test --watch=false
pnpm -C apps/school-lite test --watch=false
pnpm -C apps/api test
pnpm -C apps/api test:e2e
pnpm -C apps/worker test
pnpm -C apps/mobile test
```

### Scope and limits

The workspace lint script runs the configured API, worker and mobile lint commands. Web and school-lite have no package lint scripts. Angular compilation and TypeScript were run on both. The visual checks are heuristics for visible viewport elements. They do not certify accessibility over gradients, images, translucent layers or every possible custom palette. They are not a pixel comparison against approved baselines. OS-owned picker popups, physical printing, every tooltip, every role and every mobile subpage were not independently verified. Screenshots may contain local school data and should remain private.

The first full-reload crawl encountered HTTP 429 responses. The successful run navigated within Angular. The first platform build caught a relative import error. The earliest policy test was interrupted by an API restart. All three were repeated after correction. The browser audit also caught white academic-year surfaces, weak billing and timetable contrast and inherited modal button sizing. The public comparison caught three outer wrappers inheriting text color. Those were isolated and compared again.

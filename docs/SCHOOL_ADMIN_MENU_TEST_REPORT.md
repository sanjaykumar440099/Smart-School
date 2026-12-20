# Green Valley School ERP verification

Tested locally on 20 December 2026. [Sign in](http://green-valley-school.localhost:4300/login) · [Accounts and seed](SCHOOL_ADMIN_MENU_SEED.md) · [Before](GREEN_VALLEY_MENU_INVENTORY.md) · [Every link](GREEN_VALLEY_MENU_MAPPING.md) · [334 requested features](MISSING_SCHOOL_ADMIN_MODULES.md)

|Metric|Count|
|---|---:|
|Existing Angular routes eligible for standalone ERP links|59|
|Existing parent menus relevant to Green Valley|3|
|Existing child menus beneath these groups|44|
|Newly created expandable parent menus|0|
|Newly created nested child menus|0|
|New standalone page links|1|
|New section headers|7|
|Enabled menus including expandable groups, excluding headers|62|
|Corrected route mappings|0|
|Missing Hindi translations in the displayed navigation|0|
|Duplicate menus resolved within this tenant|0|
|Successfully tested pages|59|
|Broken navigation links in final pass|0|
|Confirmed missing frontend editors with an existing API|1|
|Entire missing School Admin module categories identified|5|

The 59 destinations comprise 16 regular routes, nine timetable modes and 34 website tools. One more Angular page needs a student ID and is intentionally not standalone. The 44 nested pages sit under Academics, Timetable Management and Website Management. The other 15 are direct links. The seven section labels bring the total to 69 visible labels. A separate lab-only group and directory remain restricted to their original tenant.

## Browser evidence

Playwright drove headed Chrome. Logged in via the existing accounts, inspected [Navigation Management](green-valley-navigation/02-management.png), [catalog](green-valley-navigation/18-catalog.png), [school access](green-valley-navigation/20-school-access.png) and [effective preview](green-valley-navigation/21-preview.png). Saved [module changes](green-valley-navigation/04-modules.png) and [the local term](green-valley-navigation/05-access.png) through Super Admin. The versioned navigation save used the reusable seed.

- [Initial sidebar](green-valley-navigation/01-before.png) · [Dashboard](green-valley-navigation/09-dashboard.png) · [All expanded links](green-valley-navigation/10-all.png) · [Hindi](green-valley-navigation/12-hindi-all.png)
- [Bilingual search](green-valley-navigation/13-search.png) · [Compact](green-valley-navigation/14-compact.png) · [Mobile](green-valley-navigation/15-mobile.png) · [Tablet](green-valley-navigation/16-tablet.png) · [Re-login](green-valley-navigation/17-signed-in.png)
- [Admission modal](green-valley-navigation/page-new.png) · [Timetable](green-valley-navigation/page-daily-routine.png) · [Private website menu editor](green-valley-navigation/page-menus.png)

All 59 links were clicked individually. The final run checked exact path, visible content, current-page highlight, icon glyph and request or console errors. All passed. Three groups persisted after refresh. The compact toggle persisted. English and Hindi each matched 69 labels without reload. English parent search found nine timetable links and Hindi child search found the publish tool. Mobile navigation closed on selection. Sign-out and sign-in returned all links. The workflow verified page opening without submitting business records or publishing.

## Data and access verification

- Green Valley had 10 of 13 modules enabled and two links visible. A local access-only activation retained Basic. No invoice was issued and no payment was recorded. The school role retained its original 34 grants.
- The first browser pass returned HTTP 500 for the leave request, schedule catalog and result settings APIs. Verified the domain, tenant metadata and database owner. Applied the four existing school migrations for timetable, homeroom and leave, online results and report photo to ss_d47ba3aeca94427d9aa387fbc4bbeff2. Prisma reported all 25 migrations current. Counts matched for all 61 previously existing application tables. This is a count check, not a per-row checksum.
- Checksums matched for all platform website rows, domains, role grants, subscription invoices and other schools’ subscriptions and module assignments. All 63 original menu objects matched after seeding. The original plans and unrelated overrides were retained.
- Green Valley school tokens returned 200 on sidebar and students, 401 on platform menu read and reorder, and 401 on a mismatched tenant host. Navigation Lab B Accountant retained Dashboard, Fees and Billing only. Student and transport requests returned 403. Direct student navigation redirected to dashboard.
- [Public school website](green-valley-navigation/19-public.png), [Website Builder](green-valley-navigation/22-builder.png), Super Admin sidebar and [teacher dashboard](green-valley-navigation/23-teacher.png) opened. [Student result verification](green-valley-navigation/26-student-verified.png) accepted the existing demo parent and child selection. There is no standalone student login in the mobile router.
- **Separate regression finding** — [parent portal](green-valley-navigation/24-family.png) on greenvalley.localhost, a different demo school, authenticated and returned 200 for family data. Its Communications endpoint returned 403 because the school is assigned only Portal and Examinations. The parent screen remained loading. The family loader requests both together. That school and the mobile flow were left unchanged under the ERP-only scope.

## Code checks

|Suite|Result|
|---|---|
|pnpm lint|Passed configured API, worker and mobile scripts. The Angular web apps have no project lint scripts|
|tsc --noEmit|Passed API tsconfig.json including tests and Web and School Lite tsconfig.app.json|
|Angular production builds|Web and School Lite passed|
|Nest API build|Passed|
|API Vitest|109 passed|
|API test:e2e|2 passed|
|School Lite ng test --watch=false|50 passed|
|Web ng test --watch=false|44 passed|
|Worker tests|11 passed|
|Mobile ng test --watch=false|23 passed|
|Total automated tests|239 passed|
|git diff --check|Passed|

Commands used pnpm --filter @smart-school/<package> with build, test, test:e2e or exec tsc. During concurrent builds one API run timed out in the branding WebP test. A full rerun with pnpm --filter @smart-school/api exec vitest run --maxWorkers=2 passed all 109 without changing assertions or timeouts. No production data was accessed or deployed.

# Local navigation verification

## Automated checks

|Command or target|Result|
|---|---|
|pnpm lint|Passed configured scripts. Web and School Lite have no project lint script|
|API tsc --noEmit -p tsconfig.json including tests|Passed|
|Web and School Lite tsc --noEmit -p tsconfig.app.json|Passed|
|Production builds for API, Web, School Lite|Passed|
|API unit and test:e2e|108 + 2 passed|
|School Lite and Web ng test --watch=false|49 + 44 passed|
|Worker and mobile tests|11 + 23 passed|
|Prisma platform deploy and repeat check|Passed, no pending migration on repeat|
|git diff --check|Passed|

Total 237 automated tests. Run the package scripts with pnpm --filter @smart-school/<package> from the repository root. The API e2e count is the existing suite. The following browser checks are additional and are not counted as automated unit tests.

## Browser and request checks

- Created and ordered a group and child. Checked draft preview, save, school overrides, reset, reapply and [audit history](navigation-walkthrough/32-history.png). See the [illustrated steps](SUPER_ADMIN_MENU_MANAGEMENT_GUIDE.md).
- Checked [Basic](navigation-walkthrough/19-basic.png), [Standard](navigation-walkthrough/15-standard.png), [Premium](navigation-walkthrough/09-active.png) and [temporary upgrade](navigation-walkthrough/21-upgrade.png). Standard and restricted Premium transport returned 403. Reset restored transport on C, then denial was reapplied. The temporary upgrade on B was reversed.
- [Accountant](navigation-walkthrough/16-accountant.png) student API returned 403 and direct student navigation redirected to dashboard. [Principal](navigation-walkthrough/17-principal.png) lost student access during the session, redirected and received 403. Restoring the grant restored 200. [Revocation](navigation-walkthrough/20-revoked.png).
- Anonymous sidebar, mismatched host and school token against platform reorder returned 401. Website settings returned 403 for B and 200 for C. [Hidden Analytics](navigation-walkthrough/22-hidden-only.png) remained authorized. [Denied Transport](navigation-walkthrough/23-module-denied.png) was blocked.
- Verified active highlighting, Hindi and English, compact and 375px mobile navigation. Checked [public site](navigation-walkthrough/27-public.png), [builder](navigation-walkthrough/28-builder.png), [private CMS](navigation-walkthrough/29-cms.png) and [teacher app](navigation-walkthrough/26-mobile-content.png). These were smoke checks, without publishing changes.
- The [Swagger filter](navigation-walkthrough/33-swagger.png) and OpenAPI document exposed 21 platform and school operations across 15 paths, excluding public website navigation.

## Data checks

|Local platform entity|Before|After|
|---|---:|---:|
|Schools|11|14|
|Memberships|304|319|
|Subscriptions|1|4|
|Platform users|301|306|
|Websites|11|11|

The additions match three lab schools, their subscriptions and five users with memberships at all three. All 61 original keys remained alongside two new entries at revision 7 with seven history records. These checks compare counts and keys, not full row hashes. The Standard restrictions affect that plan globally in development. There were no pre-existing Standard subscribers.

An unrelated pre-existing Maple Grove demo schema gap caused a missing SchoolRoutine table. Applied the four pending school migrations for timetables, homeroom and leave, online results and authorized report photo to that local tenant only. Corrected ownership of newly created objects for its tenant DB role. Teacher overview and timetable both returned 200. Before and after counts were 100 students, five staff and 100 enrollments.

## Local logins

Use http://localhost:4201/platform/login with builder-admin@example.test. Its password is the admin entry in the existing local builder file. For http://navigation-a.localhost:4300/login substitute b or c for the other labs. Choose SCHOOL_ADMIN, PRINCIPAL, ACCOUNTANT, RECEPTIONIST or EXAM_CONTROLLER. Read the local credentials in a private PowerShell window.

```powershell
(Get-Content -Raw "$HOME/.smart-school-builder-local.json" | ConvertFrom-Json).admin
(Get-Content -Raw "$HOME/.smart-school-navigation-local.json" | ConvertFrom-Json).SCHOOL_ADMIN
```

Keep these files outside Git. Browser coverage sampled roles, actions and combinations. Receptionist and Exam Controller were provisioned without an independent full browser run. No production deployment or comprehensive endpoint audit was performed.

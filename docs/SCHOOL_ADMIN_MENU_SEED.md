# Green Valley development menu setup

## Target and accounts

Use [School Admin login](http://green-valley-school.localhost:4300/login) with website-school@example.test. Use [Navigation Management](http://localhost:4200/platform/navigation/dashboard) with builder-admin@example.test. Local passwords were already present. Read them only in a private PowerShell session.

```powershell
(Get-Content -Raw "$HOME/.smart-school-website-local.json" | ConvertFrom-Json).school
(Get-Content -Raw "$HOME/.smart-school-builder-local.json" | ConvertFrom-Json).admin
```

## Repeat the configuration

1. Start local Docker PostgreSQL and the local API on port 3000. Use Node 24 and the repository's workspace dependencies. Confirm the verified domain green-valley-school.localhost and school ID d47ba3ae-ca94-427d-9aa3-87fbc4bbeff2. The similarly named greenvalley tenant is separate.
2. In the [school workspace](http://localhost:4200/platform/schools/d47ba3ae-ca94-427d-9aa3-87fbc4bbeff2), inspect Modules and Subscription. The original Basic trial expired December 19. The local access-only agreement now runs through March 31, 2027 UTC. Leave it unchanged while active. Admissions, Attendance and Analytics were enabled using the module controls. All 13 platform assignments are now on. Website administration is an additional built-in capability.
3. Confirm the SCHOOL_ADMIN role has the [listed school permissions](GREEN_VALLEY_MENU_INVENTORY.md). No new grants are required. Ensure the local tenant schema has all migrations through 20261219043000_authorized_report_photo. Never run the platform migrations against a school database.
4. Run the following from the workspace root.

```powershell
Set-Location -LiteralPath 'E:\my projects\Smart-School'
npm run seed:school-admin-menus
npm run seed:school-admin-menus
```

5. Open [Menu preview](http://localhost:4200/platform/navigation/preview), choose Green Valley School · green-valley-school and SCHOOL_ADMIN. Leave the actual plan selected. Compare [the preview](green-valley-navigation/21-preview.png) with [the registered routes](GREEN_VALLEY_MENU_MAPPING.md). Refresh or refocus School Lite.

## What the command does

apps/api/scripts/seed-school-admin-menus.mjs uses the existing local cluster guard, verified domain and local Super Admin login. LOCAL_NAV_ADMIN_EMAIL and LOCAL_NAV_ADMIN_PASSWORD can supply another authorized development login. The API address is fixed to loopback. It compares the local revision and payload, validates the school preview against the route catalog and uses the revision-checked menu save endpoint. Swagger is at [API docs](http://localhost:3000/api/docs).

Seven school-scoped SECTION_HEADER keys and gv.admit are added to existing SchoolNavigation JSON. The optional policy.presentation entry groups roots and sets approved child icons only for the selected school. The resolver filters access before grouping. The seed retains the original menus and does not provision modules, issue grants, renew agreements or change website content. Later edits to an existing presentation are retained. Conflicting keys or incomplete route coverage stop the command for review.

Revision 7 became 8. Both follow-up runs returned “Already configured at revision 8” with 59 authorized destinations. To withdraw these shortcuts, archive the school-specific entries in Navigation Management and inspect the preview. The original shared entries still exist. Access-term and module changes are separate controls.

# Fixed website template cleanup

18 December 2026 · Smart School · Local development verification

## Outcome

Super Admin can no longer select, assign, or preview a fixed design. Existing schools can still edit their content and publish under their saved presentation. School websites without a publication show a branded English or Hindi **Website Coming Soon** page with a school login link. No builder was implemented. No schema change, production operation, or seed run was needed.

## Audit and recovery checkpoint

The working tree on main was clean, including the index, before editing. Commit `edba753` introduced Academic Classic, Modern International, Kids Paradise, Smart Digital School and Nature Green Campus together with unrelated teacher, timetable, shell, login and environment changes. Its parent is `46c2be3`. Reverting the entire commit would also undo ERP work. Only the two platform school workspace files were returned to their parent versions after reviewing their gallery-only diffs.

Before editing, a local Git branch `recovery/website-before-cleanup-edba753` was created at `edba753`. The commit file inventory and a PostgreSQL custom-format archive of all five website tables are in `$HOME/.smart-school-recovery/edba753/audit.txt` and `$HOME/.smart-school-recovery/edba753/website.dump`. The archive contains private content and enquiries. Keep it out of Git and restrict access. It is a selective local backup, not a full ERP backup.

## File inventory

Removed from the application

- `apps/api/scripts/seed-websites.mjs`, `apps/api/scripts/site-media.mjs` and `apps/api/src/website/demo.ts` supplied demo sites and media.
- `apps/api/src/website/catalog.ts` held the five preset definitions, defaults, and layout assignment helpers. Shared validation moved to `content.ts`.
- `apps/web/src/app/features/platform/schools/website-templates/template-gallery/gallery.{ts,html,scss,spec.ts}` and `docs/website-screens/platform.png` represented the discontinued gallery.
- `apps/web/public/assets/website/0.webp` and `2.webp` through `37.webp` were tracked demo images introduced in that commit. Uploaded media and published copies in PostgreSQL remain intact.

Modified or added

- `apps/api/src/app.module.ts` and `apps/api/src/website/website.controller.ts` remove the platform template controller. The GET templates endpoint and GET/PUT school assignment endpoints under `/api/v1/platform/website` are gone. The school editor response uses `available` and `schema` instead of assignment metadata. No role or permission records were removed. The school admin guard remains.
- `apps/api/src/website/content.ts` contains the shared content rules and publication filters. Draft writes cannot change the four stored layout keys. Restore copies historical content while retaining current presentation. Publication retains the existing live identifier and creates a revision snapshot. A draft-only site cannot be published for the first time during transition.
- `apps/web/src/app/features/platform/console/school-workspace.{ts,html}` remove the gallery tab and its inline translation. Branding, Domains, school details, modules, subscriptions and finance remain.
- `apps/school-lite/src/app/features/website-management/editor.{ts,html}` and `models/editor.ts` remove preset defaults, names, reset and layout selectors, including obsolete Hindi labels. The website management navigation still serves actual content tools. No shared language dictionary needed removal.
- Both apps' `src/app/features/public-website/public.{ts,html}` preserve the public routes and handle missing publications and API timeouts. Bare local hosts keep their original landing pages. Web adds a bounded tenant-config request in `src/app/core/tenant/tenant-config.service.ts`.
- `apps/web/src/app/features/public-website/models/site.ts` and `shared/coming-soon.{ts,html,scss,spec.ts}` supply the neutral content contract and shared tenant-branded fallback. The shared site renderer and its legacy styles remain for published sites and content previews.
- Tests changed in `apps/api/src/website/content.spec.ts`, `apps/api/src/public/public.service.spec.ts`, `apps/api/test/app.e2e-spec.ts` and `apps/mobile/e2e/website.mjs`. The old gallery smoke script now exercises compatibility. Two stale assertions were updated for the existing tenant-scoped WebP endpoint and health route.
- This report records the handoff. No package, lockfile or dependency was removed. Sharp remains necessary for image processing. The reusable media service, PDF/image handling, menus, galleries, bilingual editing, SEO, notices, events, enquiries, tenant resolution, public routes and version history remain in service.

## Data and migration

The already-applied migration `database/platform/prisma/migrations/20261217140000_website/migration.sql` and Prisma schema remain unchanged. After browser testing, SHA-256 comparisons of sorted PostgreSQL COPY rows from a fresh local dump and the checkpoint matched for every table, including binary media.

| Table | Decision | Local rows | Next step |
| --- | --- | ---: | --- |
| Website | Refactor later | 5 | Preserve draft, live JSON, school ownership, revision, pending state and dates. Deprecate assignedTemplate. Keep liveTemplate for compatibility. |
| WebsiteAssignment | Deprecate | 5 | Retain historical records. No active assignment API or writes. |
| WebsiteVersion | Reuse | 5 | Preserve snapshots and legacy template metadata until migrated and verified. |
| WebsiteAsset | Keep unchanged | 200 | Retain tenant ownership, media identifiers, MIME types and bytes. |
| WebsiteEnquiry | Reuse | 50 | Retain follow-ups, private remarks and WebsiteLeadStatus enum. |

No table is approved for removal. Existing local demo accounts, roles, schools, branding assets and domain mappings remain. Before creating builder-only sites, add a forward migration to allow a site without the required assignedTemplate column value, or use separate versioned storage. Backfill by school, verify public pages, translations, media references and historical restores, then retire the compatibility renderer only after sign-off. Obtain separate approval for any deletion.

## Verification

| Check | Result |
| --- | --- |
| Angular production builds and app TypeScript checks | Web and School Lite passed, using production ng build and tsc --noEmit against tsconfig.app.json. |
| Backend | Nest build and tsc --noEmit -p tsconfig.build.json passed. |
| Unit tests | 36 web, 42 School Lite and 81 API passed. Includes bilingual fallback, privacy filtering and restore behavior. |
| Integration | 2 API e2e tests passed, including 404 for removed routes and 401 for unauthenticated CMS. |
| Lint | API type-aware lint passed with existing warnings. Targeted Oxlint passed on the website UI, workspace, tenant service and browser script. Root pnpm lint failed on two unused imports in the unrelated mobile my-timetable.page.spec.ts. |
| Broader TypeScript | API tsc --noEmit including tests reported 25 errors in openbao-secret-store.spec.ts and one in tenant-database-client-manager.service.spec.ts. Both files were untouched. |
| Local Chrome | Super Admin and School Admin login and logout, school workspace, Branding and Domains tabs, verified domain display, removed tab, CMS dashboard and sidebar passed. |
| Public compatibility | Green Valley, Maple Grove, Riverbank, Sahyadri and Sunrise rendered using live API data. Tested published media, cross-tenant rejection and unknown host 404. All five stored drafts passed validation. |
| Fallback | Simulated only the publication 404 in Chrome on ports 4200 and 4300, with real Green Valley branding and navigation to /login. No live school was unpublished. |
| Integrity | 265 website rows matched backup. git diff --check passed. |

To repeat the browser test, use the local demo data, API on port 3000, web on 4200, School Lite on 4300 and the existing private local credentials file `$HOME/.smart-school-website-local.json`. Run `node apps/mobile/e2e/website.mjs` from the repository root. The script expects the five local demo hosts and Chrome. Authentication can create normal session and audit records. No settings, domains, branding or live publications were changed through the UI. Production and third-party DNS were not tested.

## Recovery and rollout

1. Use `git worktree add --detach ../Smart-School-before-cleanup recovery/website-before-cleanup-edba753` from the repository root to inspect the old version separately. Compare only the files listed above. Preserve any subsequent local edits before applying a reviewed rollback.
2. Deploy the API and both Angular clients together because the school editor response changed. Restart development servers after switching versions. A code rollback requires the matching clients and API. No database rollback is necessary for this cleanup.
3. If data recovery is ever needed, inspect the archive with `pg_restore --list` and use an isolated recovery database with matching school IDs and the original schema. Compare recovered rows before any approved selective import. Never restore the archive directly over live school data. The Git branch and database backup are local only.

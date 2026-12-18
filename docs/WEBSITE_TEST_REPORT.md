# Website builder validation · 18 December 2026

The initial complete run used local Chrome, Angular web on port 4200, School Lite on 4300, Nest on 3000 and the Docker development database. The final builder rerun used port 4201 because another project was using 4200. It passed against the restarted API, including the registry history and latest-version checks. The browser driver is under apps/mobile/e2e because the workspace already provides Playwright there. The tested surfaces are web applications.

| Check | Result |
|---|---|
| API unit tests | 85 passed |
| API integration tests | 2 passed |
| Angular web | 36 passed |
| School Lite | 42 passed |
| API build, Angular web and School Lite production builds | Passed |
| TypeScript and repository lint | Passed with no blocking errors |
| builder.mjs and website.mjs | Both exited 0 in the full run |
| Generator | Created four component files in a temporary copy, rejected a duplicate version |

## Evidence and scope

- Chrome opened all five starter sites and checked mobile overflow. The Super Admin flow used actual drag-and-drop, including a two-column row, undo/redo, preview, save and assignment. [Builder](website-builder/builder.png) · [Dashboard](website-builder/dashboard.png)
- The school flow checked the locked footer and server-side refusal, uploaded banners, saved and previewed a draft. Some fixture edits, including navigation, gallery, events and pages, used authenticated API calls from the browser test. [CMS](website-builder/cms.png)
- Verified invalid version rejection, duplication, and mounting all 50 built-in variants. Mounting verifies renderer dispatch. It does not certify every variant's visual appearance or every option combination.
- Confirmed public navigation, language changes, gallery, banner interaction, custom page preservation across assignment changes, restoration and enquiry persistence. The seed originally had ten pages and five banners. The test published an eleventh page and confirmed restoration to ten pages and five banners.
- The legacy suite checked separate school origins and media boundaries, authentication, Branding and Domains, school content management and an unpublished fallback simulated by an intercepted response. The builder run used actual API data.

## Reproduce

Use only the [local fixture environment](WEBSITE_SEED_DATA.md). These scripts write test data, including uploads and enquiries. The builder exercise refuses a pending draft and restores the Green Valley fixture's pre-test published content and original starter design. Do not run against edited customer data. The legacy suite expects its own local accounts and the default port 4200.

```powershell
$env:BUILDER_WEB_PORT='4201'
node apps/mobile/e2e/builder.mjs
# With Smart School on its default port and legacy fixtures present
node apps/mobile/e2e/website.mjs
```

Inspect screenshots and test edge cases before rollout. Outstanding coverage includes physical touch devices, browser engines beyond Chrome, independent editing of every CMS field via UI, a second real extension version, high concurrency and a production deployment.

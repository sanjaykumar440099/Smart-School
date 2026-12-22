# Transport verification • 21 December 2026

Local Green Valley development environment only. No production deployment or external push. [Implementation matrix](SMART_TRANSPORT_IMPLEMENTATION_STATUS.md) · [Runbook](TRANSPORT_MANAGEMENT.md).

| Check | Actual result |
|---|---|
| Postgres and Prisma | Platform and template migrations passed. Worker reported 14 active school migrations completed. Local demo seed repeated. |
| Production compilation | Nest API, web, School Lite and Ionic Angular builds passed. CommonJS optimization warnings include Leaflet and Excel dependencies. |
| TypeScript | API tsconfig.json and all three frontend tsconfig.app.json checks passed. |
| Workspace lint | pnpm lint passed for projects with a configured lint script. |
| Test suites | 127 API unit, 2 API integration, 60 School Lite, 59 web and 23 mobile tests passed. These 271 tests include existing functionality. |
| Native preparation | Capacitor update detected the background plugin for Android and iOS. No native binary build, device run or locked-screen verification. |
| Browser | Playwright and installed Chrome in headless mode. Simulated geolocation only. Reviewed 3 parent socket events in the final four-role run. |
| Transport report | Opened the worksheet XML in XLSX and read generated PDF text. Both included Alambagh and DEMO-BUS-7. CSV showed 27 occupied and 13 free, with Gomti Nagar at 25 of 25. |
| Account cleanup | Zero active transport demo users after tests. Browser QA adds disabled accounts and fictional attendance records. |
| Warning | Local API emitted a PostgreSQL client concurrent-query deprecation warning. Investigate before a pg 9 upgrade. |

## Browser evidence

1. [Super Admin catalog](transport-walkthrough/32-modules.png) and [Swagger](transport-walkthrough/33-swagger.png) rendered. Module activation used the local seed. No production configuration changed.
2. [Dashboard](transport-walkthrough/01-dashboard.png), [vehicles](transport-walkthrough/02-vehicles.png), [document upload](transport-walkthrough/03-documents.png), [fuel](transport-walkthrough/04-fuel.png), [staff driver](transport-walkthrough/13-driver.png), [route](transport-walkthrough/14-route.png) and [fare](transport-walkthrough/15-fare.png). The five-stop route save used the form. Development [map clicks and reordering](transport-walkthrough/27-draft.png) were checked separately.
3. [Allocation](transport-walkthrough/17-allocation.png), [invoice](transport-walkthrough/18-invoice.png) and [maintenance](transport-walkthrough/19-maintenance.png). Duplicate registration, full bus, duplicate student and [maintenance scheduling](transport-walkthrough/20-restricted.png) returned HTTP 409.
4. [Ionic driver](transport-walkthrough/21-driver.png) started the assigned trip, [parent](transport-walkthrough/22-parent.png) and [fleet](transport-walkthrough/23-fleet.png) received the simulated position. The [helper](transport-walkthrough/24-helper.png) recorded boarding. [Parent status](transport-walkthrough/25-boarded.png) updated. The helper recorded drop-off and marked remaining demo passengers absent. [Completion](transport-walkthrough/26-finished.png) cleared active parent access.
5. [Parent request](transport-walkthrough/29-request.png), [school approval](transport-walkthrough/30-review.png) and [history scrubber](transport-walkthrough/31-history.png) were exercised. Approval is a review decision only.
6. [Hindi](transport-walkthrough/09-hindi.png), [mobile](transport-walkthrough/10-mobile.png), [dark theme](transport-walkthrough/12-dark.png) and [reports](transport-walkthrough/08-reports.png) were sampled. Full translation and responsive coverage remain incomplete.

Earlier dashboard and simulator screenshots show intermediate builds. The empty occupancy defect was fixed by resolving the year covering the service date. The original development map omitted tiles because the browser test blocked external resources. Later runs allowed OpenStreetMap tiles for fictional locations. An initial mobile Vite resolution failure was fixed by adding direct mobile dependencies.

## Reproduction

Use [seed and startup](TRANSPORT_MANAGEMENT.md) and [browser simulation](GPS_SIMULATOR_GUIDE.md). The --route branch of the original browser exercise targets existing local QA fixtures and is not a clean repeatable seed. Do not repeat destructive trip or attendance scenarios against customer data.

```powershell
pnpm lint
pnpm --filter @smart-school/api exec tsc --noEmit -p tsconfig.json
pnpm --filter @smart-school/api build
pnpm --filter @smart-school/api test
pnpm --filter @smart-school/api test:e2e
foreach ($app in 'web','school-lite','mobile') {
  pnpm --filter "@smart-school/$app" exec tsc --noEmit -p tsconfig.app.json
  pnpm --filter "@smart-school/$app" build
}
pnpm --filter @smart-school/web test --watch=false
pnpm --filter @smart-school/school-lite test --watch=false
pnpm --filter @smart-school/mobile test
node apps/api/scripts/transport-browser.local.mjs --map
node apps/api/scripts/transport-browser.local.mjs --timings
```

Unverified cases include actual driving, mapping providers, expired licences, revoked memberships, unauthorized family and cross-tenant access, role entitlement disablement, SOS receipt, concurrent duplicate billing, road ETA, QR, production throughput, full drop workflow and native GPS. See the [physical test procedure](TWO_PHONE_TESTING_GUIDE.md).

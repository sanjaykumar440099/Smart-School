# Fee verification • Green Valley • 23 December 2026

The local PostgreSQL platform and 14 active local school databases received the migration set. The browser workflow used Green Valley School, class 1-A in 2026–27. The demo fixture added pupils and buses. School Admin created the academic charges, route fees and allocations, discounts, payments and reminders through the interface. This is development data. No production deployment or real payments took place.

## Browser evidence

- School Admin showed the five database-driven fee links. The expanded menu and the class fee preview are pictured in the [walkthrough](README.md).
- Chromium used the development map fallback. The existing API process did not have development map mode enabled, so the route creation and assignment test used a separate API instance on localhost port 3041. That instance has been stopped. The final receipt, reminder and parent checks used port 3000.
- The family test used the built web client on loopback port 4283. It checked both children, ₹9,000 annual dues and ₹200 left on April transport. The previous parent total used only the ten latest invoices. The corrected summary counts all non-cancelled invoices.
- The cash scenarios left eight demo receipts totaling ₹5,900 and sixteen invoice allocations. There were no invoices paid above face value. The browser sent nine overdue in-app reminders for one child, then zero on repeat. These are school inbox records. No external notification was sent.
- Downloaded English and Hindi PDFs. Text extraction confirmed the transport line in GVS102, its absence in GVS101 and Hindi amount wording. The PDFs represent a specific test run. School details come from Green Valley's local tenant data. Its public phone was unavailable, so the receipts omit that field.
- School Admin was exercised in light and dark appearance and in English and Hindi. This was a desktop Chromium test. No device or Play Store test was performed.

## Cases checked

| Case | Observed result |
| --- | --- |
| Class setup | ₹350 + ₹100 + ₹50 = ₹500 a month |
| GVS101 | ₹500 academic, no ride, ₹500 paid |
| GVS102 | ₹500 academic and ₹300 bus, ₹600 paid, ₹200 bus dues |
| GVS103 | ₹400 discounted academic and ₹400 bus |
| GVS104 | ₹300 discounted academic and ₹300 bus |
| GVS105 | ₹400 discounted academic without a bus |
| GVS106 | ₹400 against ₹500. A rollback test paid ₹550 more and left ₹50 in May |
| GVS107 | ₹600 allocated as ₹500 and ₹100 |
| GVS108 | ₹1,300 allocated as ₹500, ₹500 and ₹300 |
| GVS109 | Three months covered by ₹1,500 |
| GVS110 | ₹400 academic and ₹300 bus. Payments ₹450 and ₹550 cleared April and applied ₹300 to May. Stopping from February removed future bus dues while the first receipt retained its original ₹250 bus balance |

The PostgreSQL integration script also verified three concurrent replays against an existing receipt, changed-body rejection, another family's receipt denial, invalid webhook signature rejection, discounted carryover, three distinct partial receipts, transport waiver independent of an academic concession, unused credit and credit reapplication after stopping and restoring service. Additional financial mutations used a transaction deliberately rolled back. PostgreSQL sequence numbers can have gaps after rollback.

## Test commands and results

| Command | Result |
| --- | --- |
| pnpm --filter @smart-school/{api,school-lite,web,mobile} build (run separately) | All four builds passed |
| pnpm lint | Passed. Removed four new warnings and reran API lint |
| tsc --noEmit using API tsconfig.json and school-lite, web and mobile tsconfig.app.json | Passed |
| pnpm --filter @smart-school/api test | 145 passed |
| pnpm --filter @smart-school/api test:e2e | 2 passed |
| pnpm --filter @smart-school/school-lite test --watch=false | 67 passed across all 50 files with VITEST_MAX_WORKERS=1. Two workers timed out in the first run |
| pnpm --filter @smart-school/web exec ng test --watch=false | 60 passed |
| pnpm --filter @smart-school/mobile exec ng test --watch=false | 23 passed |
| node apps/api/scripts/fees-integration.local.mjs --local-demo | Passed with local development environment |
| GET /api/docs/openapi.json | HTTP 200. Nine ledger routes and the callback route present |

## Remaining boundaries

- The test gateway needs server-managed merchant credentials. The QR points to hosted checkout. Direct UPI intent QR, merchant onboarding inside School Admin and consolidated online refund handling remain open. No provider transaction or positive provider webhook was simulated. Only the invalid signature path was verified.
- Reminders are in-app only. Delivery preferences per guardian and external messaging connectors remain open. Scheduled runs and exports were not exercised end to end.
- Student photographs are unavailable in the current student record. Fee names entered by staff remain in the language supplied. Some payment and status codes use their stored labels.
- The older fee features remain reachable through the legacy route. Consolidated allocations block individual legacy refunds to preserve receipt integrity. Existing legacy transport bills are preserved.
- A PostgreSQL driver deprecation warning appeared during integration testing. Angular reported dependency optimization warnings. No test failed in the completed reruns.

# School fees • local walkthrough

Use the school-hosted School Admin app at [Green Valley](http://green-valley-school.localhost:4300/school/fees/setup). Sign in with a school administrator account. The five entries come from the platform navigation revision and remain subject to the school's module and role permissions.

![Fees menu](01-menu.png)

[Verification results and remaining limitations](VERIFICATION.md)

## 1. Class-wise Fee Setup

Select the academic year, class and optionally section. Choose the first billable month. Add each academic component with its amount, admission applicability, frequency and applicable months. Preview the eligible pupils and check the total for the selected period before saving. The demo uses class 1, section A, monthly tuition ₹350, computer ₹100 and library ₹50. The resulting annual academic fee is ₹6,000 per full-year pupil. Include only academic charges here. Adjustments skip paid academic months.

![Class fee preview](02-setup.png)

## 2. Transport

In Transport Management → Routes set a monthly rate and effective month. A stop can override that rate under Times. Use Student Allocation to pick the bus, filter students, select a pickup stop per student and choose the start month and optional last month. A custom rate, concession or free ride applies to the current selection. Save separate selections for different policies. In Assigned students choose an effective month before confirming removal or suspension. A credit from reduced paid transport charges stays in the transport scope.

![Bus route](03-BUS-01.png)
![Pickup and fare assignment](04-BUS-01.png)

## 3. Student Fee Discount

Search for the admission number, then choose the student. Select academic, transport or both. Enter a reason, optionally select components and check unpaid months. Preview before saving. A new concession replaces the selected scope for those months. Use Remove discount to reverse a concession on unpaid months.

![Discount preview](05-discount.png)

## 4. Fee Collection

Search for GVS102 and choose Priya Singh. The annual ledger includes every month. Check April to focus on a single month. Without a selection the oldest unpaid month comes first. Selected months take priority, then unallocated money flows through other eligible months. Within each month the academic balance is cleared first. Select one scope to restrict allocation. Check the payment preview before confirming. A transfer or cheque requires a reference. Use payment history to print again without recording a second payment.

![Fee collection](06-collection.png)
![Split example](07-split-102.png)

[Priya with bus](receipt-102.pdf) · [Aarav without bus](receipt-101.pdf) · [Hindi receipt](receipt-hi.pdf)

The demo entries use cash. GVS102 received ₹600, leaving ₹200 on April transport. GVS101 received ₹500 without any transport charge. GVS106–109 exercise ₹400, ₹600, ₹1,300 and ₹1,500 against ₹500 monthly dues. GVS110 tests a ₹100 academic concession, two payments and stopping future service.

## 5. Monthly Fee Records

Filter by class, section, status, month or bus participation. Select a cell to inspect dues and history. Select recipients before clicking Remind overdue families. With no selection the action targets the filtered group. Manual reminders cover all overdue months in the year for these students. Automatic in-app reminders are opt-in under Class-wise Fee Setup. Save the due day before creating bills. Existing due dates are retained. The API checks hourly and uses the India calendar. A parent receives at most one reminder per pupil, day and month. No external SMS, WhatsApp or email delivery is configured.

![Monthly register](09-register.png)

## 6. Fee Reports and parent portal

Use the grouping selector to change between billed amounts, dues and cash received. The date and payment method filters apply to cash-based groups. The month, scope and bus filters apply to invoice groups. Use Excel or print to PDF.

![Report](10-report.png)
![Light theme](11-light.png)
![Family portal](14-family.png)

The parent web and Ionic views share the same component. Select a child, expand a month to inspect charges, then download a consolidated receipt. The school API checks guardian linkage on each request.

## Development and configuration

Use the existing local PostgreSQL and platform setup. Apply platform migrations with the platform Prisma config and run `pnpm db:migrate:schools` for local tenants. Generate both clients and rebuild the database-clients package. Start the API with `$env:NODE_ENV='development'` in PowerShell before `pnpm dev:api` for the local map fallback. Use `pnpm dev:school-lite` in another terminal. The fallback displays stop order without road distance. Do not enable the development fallback on a production host.

The platform migration versions the five menu entries. School migrations add FeePlan, FeeConcession, FeeCollection, FeeOrder, FeeSettings and RidePrice, scoped invoice fields, payment splits and transport policies. The second migration supports waived amounts with checks on the amount after concessions. Payment and discount mutations use a school database transaction and a transaction-level fee lock. Amounts passed to ledger endpoints are integer paise. Route default and stop rates use whole rupees. Percentages use basis points.

Under [Swagger](http://localhost:3000/api/docs) look for Monthly fees. The base route is `/api/v1/school/fees/ledger`. GET the year ledger using the optional year query. POST setup, discount or collect followed by /preview or /save. Additional paths include POST reminders, settings, orders, orders/{id}/check and GET receipts/{id}?lang=hi&size=A5. Use a fresh UUID key for each distinct payment, preserving the same key and request body when retrying.

### Test gateway only

Configure server environment variables in the secret store. Form the prefix `SCHOOL_RZP_` plus the uppercase school UUID without hyphens, then append `_ID`, `_SECRET` and `_WEBHOOK`. Supply only Razorpay test credentials with an rzp_test_ key and the matching webhook signing secret. Restart the local test API. Never put these values in Angular, screenshots or Git. Register a test payment-link event callback to the approved HTTPS test endpoint ending in `/api/v1/school/fee-callback/{schoolId}`. The QR encodes a hosted checkout link. Payment confirmation requires a verified captured payment. Opening the link or scanning a QR cannot produce a receipt. No live key is accepted.

### Local verification scripts

All fixture scripts are for the local demo only. Set NODE_ENV to development. Run from the repository root with Node 24. The demo fixture requires the existing transport demo parent and local Green Valley database. The browser script creates a temporary QA account and disables it on exit. Mutating flags create real demo transactions. Do not run against live schools.

```powershell
node apps/api/scripts/fees-demo.local.mjs --local-demo
node apps/api/scripts/fees-browser.local.mjs --setup --rides --discounts --collect --records --stop
node apps/api/scripts/fees-family.local.mjs --local-demo
node apps/api/scripts/fees-integration.local.mjs --local-demo
```

Build the web and API packages before running the family and integration scripts. The family script serves the local Angular build on loopback port 4283. The integration checks require the exact recorded demo state and use rollback for additional financial scenarios.

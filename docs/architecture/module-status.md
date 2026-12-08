# Smart School module status

**Status snapshot:** 8 December 2026

**Scope:** implementation in this repository, based on `prompt-school.txt`.

A formatted DOCX copy is included alongside this Markdown source.

## Status legend

- **Implemented** — working code exists and has been verified locally.
- **Foundation** — schema, API, UI, or infrastructure groundwork exists, but the end-to-end product workflow is incomplete.
- **Pending** — the module has not been implemented.
- **External setup** — code exists, but a real provider, domain, credential, or production environment is needed to validate it.

## SaaS foundation (Phase 1)

| Area | Status | Completed | Pending |
|---|---|---|---|
| Development workspace | Implemented | PNPM monorepo, Angular/Ionic app, NestJS API and worker, PostgreSQL/Redis Compose setup, generated platform and school Prisma clients. | Production deployment environment and CI/CD. |
| Platform and school databases | Foundation | Separate schemas and migration histories; each provisioned school receives its own PostgreSQL database and restricted role. | Operational school records and wider tenant-isolation tests using multiple schools and real records. |
| School registration and provisioning | Implemented locally | Super Admin registration creates school, domain challenge, admin membership, permissions and a provisioning job. Worker creates the database, applies migrations, stores its connection secret and activates the school. Retries and stale-job recovery are included. | Production secret manager and production worker deployment. |
| Authentication and sessions | Foundation | Super Admin and School Admin login, Argon2id passwords, short-lived JWTs, rotating opaque refresh tokens, logout, session checks and login audit events. | MFA, password reset flow, dedicated login-history/session management screens, invitations and account recovery. |
| Roles and permissions | Foundation | School Admin role and permissions are seeded; school guards check current membership, role, permissions and hostname. | Role and permission management UI/API; Principal, Teacher, Accountant, Parent, Student, Transport Manager and Librarian workflows. |
| Tenant resolution and domains | Foundation | Public config resolves only a verified domain for an active school. School tokens are bound to their school and host. DNS TXT challenge and verification endpoints exist. | Verify with a real school-owned domain; expand automated tests to exercise two provisioned tenants and operational data. |
| Branding | Foundation | Dynamic browser title, colors, light/dark mode, language defaults, logo and favicon. School Admin dashboard supports live color/theme preview and logo upload. Uploads are decoded, size/dimension checked and normalized to WebP. | Full Super Admin branding-management UI, richer theme controls, design application across future modules/documents, configured production bucket/CDN. |
| Asset storage | Foundation | Local development storage is tenant-keyed and ignored by Git; public local asset serving checks the verified host and current branding key. S3-compatible adapter is implemented. | Configure and validate a real S3-compatible bucket, CDN and deployment credentials. |
| English and Hindi | Foundation | ngx-translate runtime switching; browser language preference and school default language; fallback English translations. | Persist preference per user and translated database content for notices, homework and announcements when those modules are built. |
| Super Admin dashboard | Foundation | School totals, active/provisioning/failed counts, school list, registration form and DNS challenge display; proposed subscription catalog, non-binding school quotes and illustrative revenue scenarios. | Payment/settlement reporting, merchant onboarding, platform users, audit browser and full school management. |
| School Admin dashboard | Foundation | School identity/status, role, enabled-module count and branding controls; read-only subscription terms, plan prices and invoice history. | Student/staff/attendance/fee/exam/homework metrics, reports, calendar, notifications and user/permission administration. |
| Audit logs | Foundation | Platform events include logins, school/domain administration and branding changes/uploads. School audit-log schema exists. | Consistent audit coverage for all sensitive actions and an authorized audit viewer/export workflow. |
| SaaS subscriptions | Foundation | Platform catalog contains the proposed Basic (up to 300 students), Standard (301–500) and Premium (501–1,000) rates for monthly, half-yearly and yearly terms; Super Admin can save or revise non-binding quotes for active schools; annual revenue scenarios and a parent/teacher pricing summary are shown; School Admin can view subscription terms and invoice history; quote changes are audited. | Trial and renewal lifecycle, issued invoices, plan capacity enforcement, payment collection, collected-revenue/settlement reporting, suspension automation and final commercial approval. Parent billing remains separate and its collection route is undecided. |
| School fee management and payments | Foundation | Tenant-scoped fee categories and academic-year/section schedules with installment totals and due dates; section-based student invoices; invoice search and balance/overdue reports; idempotent manual payment entries, receipt numbers and printable receipts; auditable refund ledger entries update invoice balances transactionally. School fee data remains in each school's database. | Parent portal and fee notifications; online UPI checkout, payment provider abstraction and signed webhooks; approved split settlement, merchant onboarding, online refunds and reconciliation. The latest pricing model's ₹20 convenience-fee minimum is proposed; its percentage/cap and provider terms remain unapproved. Manual payment/refund entries are school-side ledger records, not gateway operations. |
| Backup and restore | Implemented locally | `pnpm db:backup` creates AES-256-GCM encrypted dumps; `pnpm db:restore` decrypts into a new database. Local restore was exercised and the temporary restore database removed. | Scheduled backups, off-host retention, monitoring, managed key storage/rotation and production restore drills. |
| API health and documentation | Implemented | Health endpoints, request validation, rate limits and Swagger/OpenAPI at `/api/docs`. | Production observability, alerting and operational runbooks. |
| Background jobs and realtime | Foundation | Provisioning worker polls the platform database and retries provisioning jobs. Redis is available in Compose. | BullMQ/Redis-backed jobs and Socket.IO realtime features; neither is currently used by the provisioning workflow. |
| Production operations | Pending | Local Docker development and architecture/operations notes. | Production Nginx configuration, GitHub Actions, monitoring/OpenTelemetry/Sentry, TLS deployment, backup scheduling and release process. |

## School product roadmap (Phases 2–12)

These are planned modules; their data models, APIs and user workflows are not yet built. The `admissions`, `attendance` and `fees` module codes currently used at school registration are feature flags only, not completed product modules.

| Phase | Module | Status | Main work remaining |
|---|---|---|---|
| 2 | Student management | Foundation | Tenant-scoped student and guardian records; academic years; classes/sections; atomic first enrollment; paginated search/filter directory; student profile view; School Admin student UI. Pending: edit/archive/transfer/promotion flows, additional guardian management, bulk import, documents/photos, ID cards and wider reporting. |
| 3 | Teacher and staff | Foundation | Tenant-scoped teaching and non-teaching staff profiles; searchable directory and summary counts; subject catalog; teacher-to-subject assignments by academic year and class section; staff/subject audit events; School Admin staff UI. Pending: profile edits and employment lifecycle, portal accounts/permissions, teacher attendance, timetable and substitution planning, payroll and HR documents. |
| 4 | Attendance | Foundation | Daily student attendance by academic year and section; daily active-staff attendance; roster validation; batch mark/update with audit events; present/absent/late/excused summaries; date-range reports for student sections and staff; responsive School Admin screen. Pending: leave requests, calendar/schedule integration, bulk historical import, attendance corrections/approval workflow and absence notifications through configured channels. |
| 5 | Fee management | Foundation | Implemented: fee categories and schedules by academic year/section, installments, generated student invoices, payment ledger, manual received-payment records, printable receipts, refund records, pending/overdue reports and audit events. Remaining: parent notifications/portal, online UPI checkout, provider split settlement, gateway refunds and reconciliation. This is separate from SaaS subscription quotes. |
| 6 | Examination | Pending | Scheduling, marks, grades, report cards and performance reports. |
| 7 | Homework and learning | Pending | Homework, assignments, submissions, learning materials and teacher feedback. |
| 8 | Parent and student portal | Pending | Separate dashboards, timetable, attendance, results, fees, payments, notifications and leave requests. |
| 9 | Communication | Pending | Announcements, calendar, email/SMS/push delivery and parent-teacher communication. |
| 10 | Transport | Pending | Buses, routes, drivers, student allocation and GPS integration. |
| 11 | Extended school modules | Pending | Library, inventory, visitors, canteen, health/safety, certificates and multi-campus support. |
| 12 | Advanced features | Pending | Analytics, scheduled reports, performance analysis and AI-assisted insights. |

## Verification notes

- Phase 2 student-management changes were verified with successful API and production web builds on 8 December 2026. The web build still reports the existing initial bundle budget warning (500 kB configured; 788.99 kB generated). Tests were not rerun for this phase.
- Phase 3 teacher/staff schema, permission and tenant migrations were applied to the local templates. API and production web builds passed on 8 December 2026. The web build reports the initial bundle is above the configured budget (500 kB configured; 804.40 kB generated). Tests were not run for this phase.
- Phase 4 attendance schema and permission migrations were applied to the local templates. API and production web builds passed on 8 December 2026. The web build reports the initial bundle is above the configured budget (500 kB configured; 818.29 kB generated). Tests were not run for this phase.
- SaaS billing schema and local platform migration were updated from the supplied pricing model. Platform and school billing APIs/screens, non-binding quotes, audit logging and plan/revenue summaries were added. API and production web builds passed on 8 December 2026. No payment provider, invoice issuing or collection workflow was enabled. Tests were not run for this phase.
- Phase 5 fee-management schema was applied to the local school template; the platform permission migration was applied to the local platform database. API and production web builds passed on 8 December 2026. The production web build reports an initial bundle of 856.83 kB against the existing 500 kB budget. Online payment collection and provider integration remain disabled. Tests were not run for this phase.
- Earlier Phase 1 verification includes the full workspace build, tests, lint and provisioning smoke check. The Angular startup fix passed the web test suite (7 tests) and production web build. Lint reported four non-blocking warnings.
- The provisioning smoke check covers school creation, isolated database provisioning, School Admin sign-in, host-bound access and school-scoped logo upload.
- The backup/restore commands have been tested against the local school template database.
- Local verification does not establish production readiness. Real DNS ownership, S3/CDN deployment, a production secret manager, off-host backups and payment-provider approval still require external setup.

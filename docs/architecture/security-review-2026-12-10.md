# Security and reliability review — 10 December 2026

This review checks the implementation against `prompt-school.txt` and the current repository. It records code changes made in this review separately from work that still needs external providers or operational validation. It is not a third-party penetration test or a production-readiness certification.

## Issues fixed in this review

| Area | Issue | Change |
|---|---|---|
| Proxy trust and client IP | `TRUST_PROXY` was documented but never applied to Express. Behind a proxy, forwarded client IPs were ignored, so rate limits and login audit IPs could identify the proxy instead of the caller. | API now applies the setting. Production rejects broad `true` and numeric hop-count trust; use an explicit trusted proxy IP/CIDR list. |
| School database client capacity | Concurrent first requests for different schools could race around the tenant client limit and evict clients that were being opened or used. | Opening slots are reserved under a capacity lock, active clients are not evicted, and concurrent opens fail with a stable 503 when the configured limit is occupied. |
| Provisioning recovery | A database migration running longer than ten minutes could be marked abandoned and retried while its original worker was still changing the database role and schema. | Added a persisted heartbeat, refreshed every 30 seconds. Startup only requeues a running job after two minutes without a heartbeat. |
| Existing school member account | The UI allowed an empty initial password for an existing account, but request validation rejected it before the service could reuse that account. | Blank initial passwords are normalized to absent; the service still requires a password when creating a new account. |
| School member names | Whitespace-only first or last names passed the length check and became empty after trimming. | Names are trimmed before validation. Initial passwords for new school accounts now require 16 characters. |
| Login timing | Unknown-user login requests computed a new Argon2id dummy hash on every request when no operator-provided dummy hash was set. | The generated dummy hash is cached for the process lifetime and uses the same Argon2id work parameters. |
| Payment request idempotency | Reusing a payment idempotency key with changed details silently returned a prior payment. | Retries must now match invoice, amount, method, reference and note; changed requests return a conflict. |
| API explorer | Swagger/OpenAPI was available without authentication in production. | Swagger/OpenAPI routes are mounted only outside production. |
| Smoke-test cleanup | Provisioning smoke-test cleanup deleted every user with an email matching a broad `school-admin-*` pattern. | Cleanup now deletes only the temporary user ID or the exact unique email created by that run. |
| New-school database migrations | The attendance migration added a foreign key to `StaffMember` before the teacher/staff migration created that table, so every newly provisioned school database failed. | Moved the staff-attendance foreign key into a later idempotent migration after teacher/staff table creation. Existing databases retain their already-created constraint. |

Focused tests cover proxy parsing, tenant connection capacity, provisioning heartbeats, member validation, local secret-store production refusal, and payment retry matching.

## Verification completed

- Full workspace tests passed: API 20, worker 5 and web 7 tests.
- Full workspace production build passed on Node 24.20.0. Angular reports existing bundle-budget warnings for the web and mobile initial bundles and the school-registration stylesheet.
- Workspace lint passed with nine existing warnings; no lint errors.
- Platform heartbeat migration and school attendance/staff migration were applied to the local databases.
- `pnpm verify:provisioning` passed end to end after correcting the migration order. The smoke-test school, database, role, secret and generated accounts were removed; a follow-up database check found zero remaining smoke schools or smoke Super Admin accounts.

## Production blockers that remain

- The local encrypted secret store deliberately refuses to start in production. A managed secret-store adapter, key rotation and deployment identity still need implementation and external configuration.
- UPI checkout, platform fee collection, school split settlements, gateway refunds and reconciliation remain disabled until the provider, split-settlement contract, accounting treatment and legal/commercial terms are approved. Do not accept or simulate real payments meanwhile.
- Production rate limiting still uses the in-process Nest throttler store. A multi-replica deployment needs a shared Redis-backed rate-limit store and an ingress-level abuse policy.
- MFA, password recovery and invitation/account-recovery workflows are incomplete.
- Production deployment, TLS/DNS, S3/CDN credentials, off-host scheduled backups, alerting, managed key custody and restore drills require infrastructure setup.
- Tenant isolation has focused guardrails, but it still needs a two-school end-to-end security suite covering every operational module and school database.
- Real-domain DNS verification and the live production provisioning workflow have not been validated against client infrastructure.

## Required rollout note

Apply school migration `20261208173000_staff_attendance_foreign_key` to existing tenant databases and platform migration `20261210110000_provisioning_job_heartbeat` to the platform database before deploying the updated worker/API. Keep payment collection and production deployment disabled until the blockers above are resolved and separately reviewed.

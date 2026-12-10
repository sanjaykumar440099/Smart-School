# Phase 1 foundation checkpoint

For the detailed completed/pending breakdown across Phase 1 and later product modules, see [module status](module-status.md).

## Tenant data boundaries

The platform PostgreSQL database stores school identity, verified hostnames, branding, enabled modules, memberships, roles, subscriptions, provisioning jobs, refresh-token hashes, and platform audit events. School academic and financial records belong in each school's own database. The schemas live under `database/platform/prisma` and `database/school/prisma`; each has its own migration history and generated client.

`GET /api/v1/public/tenant-config` takes the request hostname from the HTTP Host header, normalizes it, and only resolves a verified domain attached to an active school. The browser cannot pass a school ID or database URL to choose a tenant. Branding responses exclude database connection references and secret material.

The reverse proxy must preserve the public host when forwarding requests. Do not enable Express proxy trust for arbitrary clients. Production should set an explicit trusted proxy allowlist before relying on forwarded headers.

## Platform authentication

`POST /api/v1/auth/platform/login` accepts a Super Admin email and password. Passwords are verified with Argon2id. Access JWTs live for 15 minutes. Refresh credentials are random opaque values; only SHA-256 hashes are stored, and each successful refresh replaces the old token inside a database transaction. Reuse of a revoked token revokes the token family. Login is rate limited and platform sessions re-check current account status and role.

The first Super Admin is created by `apps/api/scripts/seed-platform-admin.mjs`. It refuses passwords shorter than 16 characters and never resets an existing account. Authenticated Super Admins can register a school with `POST /api/v1/platform/schools`. Registration is idempotent, creates a school admin membership and queues a provisioning row in the platform database. School login requires the current verified hostname, an active school and active membership. Access guards re-check the domain, role and current permissions on each request; the hostname must match the school ID in the token.

The worker claims queued provisioning records, creates a per-school PostgreSQL role and database, runs that database's migration history, writes school database metadata, and activates the school and its invited admin membership. Provisioning is retried up to three times after failures. A heartbeat protects long-running migrations from stale-job recovery; dead jobs are recovered after two minutes without a heartbeat. The development secret adapter stores the connection material in AES-256-GCM encrypted files under `.local-secrets/`; the encryption key stays in the ignored `.env`. This local adapter is disabled in production until an external secret manager is configured.

Domain ownership is proved with a TXT record at `_smart-school-verification.<hostname>`. Only after DNS verification will the public tenant endpoint serve a school's branding.

## Branding and language

The Angular app loads public tenant configuration before initializing ngx-translate. Runtime colours are validated as hex values and applied through CSS custom properties. Logo and favicon URLs are accepted only with HTTP or HTTPS schemes. User language choice is kept in browser storage; otherwise the school default is used. Unknown local development hosts use Smart School's fallback branding.

School Admin logo and favicon uploads require the current school's branding permission. The API accepts raster PNG/JPEG/WebP up to 3 MB and 4096 × 4096, decodes the image, normalizes it to WebP, and stores a generated school-scoped key. Local development uses ignored `.local-assets/`; production requires the S3-compatible storage adapter plus a CDN base URL. The local public asset route checks that the request host is a verified domain of the school and that the object key is currently assigned to its branding.

Local database backups use a streaming `pg_dump` pipeline encrypted with AES-256-GCM. Restores decrypt directly into a new `restore_*` database through `pg_restore`; plaintext dumps are not written to disk. Keep the independent backup key outside the repository and keep production backup copies off the application host.

## Current checkpoint and remaining Phase 1 work

Implemented: monorepo scaffolding, Node 24 / pnpm workspace setup, PostgreSQL and Redis Compose services, separate platform and school schemas/migrations, API bootstrap, health checks, development-only Swagger, rate limiting, Super Admin and School Admin authentication, school registration and provisioning worker, DNS TXT domain verification, public verified-domain branding lookup, school-scoped roles and permissions, runtime English/Hindi UI, dynamic branding with secure raster logo/favicon upload, and local encrypted database backup/restore commands. Behind a reverse proxy, configure `TRUST_PROXY` with explicit trusted proxy IPs/CIDRs; broad `true` and hop-count settings are rejected in production. Unknown-account login checks reuse a cached Argon2id dummy hash to avoid hashing a fresh value on every request.

The local end-to-end provisioning smoke test is `pnpm verify:provisioning`; it exercises Super Admin login through school activation, school login, cross-host rejection and branding updates, then removes its temporary school. The backup/restore commands have been exercised against a disposable local database. Still required before production rollout: production secret-manager integration, production deployment and backup scheduling/off-site retention, broader administration workflows, admin MFA, and expanded tenant-isolation tests for operational school records.

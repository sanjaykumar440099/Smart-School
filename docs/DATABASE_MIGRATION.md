# PostgreSQL and Prisma

The repository has separate platform and school migration chains. Use the matching prisma.platform.config.ts or prisma.school.config.ts in development. Review each migration.sql in source control. Apply migrations locally and test a clean replay before preview.

The planner compares ordered successful migration names and SHA-256 checksums, tolerating LF and CRLF. It replays the corresponding history prefix in a disposable PostgreSQL 18 container and compares ordered public catalog objects including columns, indexes, constraints, routines, triggers, enums, views and sequences. A narrow normalization handles PostgreSQL 18 varchar array casts. Review other schemas, extensions, custom policies, grants and ownership separately.

Migrations use Prisma migrate deploy in a temporary container. No pending migrations means no invocation. The SQL keyword screen blocks high-risk changes. It cannot establish semantic compatibility. Review every statement, lock, index build and maintenance window. Use an additive rollout and a later separately approved contraction. Never reset a real database. Failed Prisma migrations may require operator-led recovery. Recheck history and catalog before retry.

For schema only set DEPLOY_ACTION=schema, preview, obtain approval and run pnpm deploy:schema. Review all mapped schools. Separate databases do not share a transaction. Track completed databases in the result and preview again after interruptions.

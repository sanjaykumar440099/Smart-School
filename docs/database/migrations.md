# Database migration workflow

Smart School has two Prisma migration histories:

- `database/platform/prisma/migrations` updates the shared platform database.
- `database/school/prisma/migrations` updates each school's isolated database.

Generate clients after changing a schema with `pnpm db:generate`.

Apply platform changes once with:

```powershell
pnpm exec prisma migrate deploy --config prisma.platform.config.ts
```

New school databases receive the current school migration history during provisioning. To roll out pending school migrations to existing active tenant databases, run this from the repository root:

```powershell
pnpm db:migrate:schools
```

The command reads active school connection references from the platform database, decrypts each connection using the configured local secret store, and runs `prisma migrate deploy` sequentially for each school. It stops on the first failure so the problem can be corrected before rerunning; completed migrations are recorded by Prisma and will not be applied twice.

The local command requires `PLATFORM_DATABASE_URL`, `DATABASE_SECRET_ENCRYPTION_KEY`, and the matching `LOCAL_SECRET_DIRECTORY` configuration in the root `.env`. A production deployment must run the equivalent migration rollout with its production database credentials and secret manager before deploying API code that depends on the new schema.

# Running locally

Use Node 24 and pnpm in the Smart-School root. Start Docker Desktop. Keep the existing local environment and tenant database configuration. Verify local URLs before running migrations. Do not use a remote backend.

```powershell
Set-Location 'E:\my projects\Smart-School'
docker compose up -d platform-db redis
pnpm install --frozen-lockfile
pnpm db:generate
pnpm --filter @smart-school/database-clients build
pnpm --filter @smart-school/reporting build
```

The local active databases have already been migrated. For a separate local installation, back up first and set PLATFORM_DATABASE_URL to its local platform. Run the school command for each local tenant with SCHOOL_DATABASE_URL pointing at that database. Never reset a populated database.

```powershell
pnpm exec prisma migrate deploy --config prisma.platform.config.ts
pnpm exec prisma migrate deploy --config prisma.school.config.ts
```

Start the API with `pnpm dev:api`. In another terminal at the same root run `pnpm dev:school-lite:local`. Open http://green-valley-school.localhost:4300/login and sign in with an authorized local account. Open Academics, choose Academic Years and verify the current designation. Use Classes & Sections to select a class, add a section, then assign a teacher after creating the subject assignment in Staff.

```powershell
pnpm --filter @smart-school/api build
pnpm --filter @smart-school/api test
pnpm --filter @smart-school/school-lite build
pnpm --filter @smart-school/school-lite test --watch=false
pnpm lint
git diff --check
```

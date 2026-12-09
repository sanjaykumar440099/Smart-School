# Scheduled analytics reports

School Admins with `school:analytics:manage` can create weekly or monthly analytics schedules. Each schedule covers 7, 30 or 90 complete days in its configured IANA time zone. Weekly schedules select a day of the week; monthly schedules select a day from 1 to 28. A school can have up to 20 active schedules.

The analytics screen supports pausing or resuming a schedule, queueing a run immediately, viewing recent run status and downloading successful CSV reports. Run data is stored in the school's isolated database and retained for 180 days. CSV files are limited to 2 MiB. Report access remains school-scoped and requires analytics read access; schedule changes require the analytics management permission.

## Run the report worker locally

Start the worker from the repository root:

```powershell
pnpm dev:worker
```

The worker polls every 30 seconds, processes active schools with the analytics module enabled, and handles up to four due reports for each school in a poll. Keep the worker process running for scheduled runs and runs queued from the analytics screen to complete. The API and web app can be run separately with `pnpm dev:api` and `pnpm dev:web`.

## Database rollout

Apply the platform permission migration once:

```powershell
pnpm exec prisma migrate deploy --config prisma.platform.config.ts
```

Apply school migrations to the local school template with `SCHOOL_DATABASE_URL` set in `.env`:

```powershell
pnpm exec prisma migrate deploy --config prisma.school.config.ts
```

Roll pending school migrations out to existing active tenants with:

```powershell
pnpm db:migrate:schools
```

The current implementation stores CSV content in each tenant database and serves downloads through the authenticated API. Email delivery, external report storage and AI-generated insights are not configured.

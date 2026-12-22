# Local runbook

Use the Smart-School root, Node 24 and the workspace pnpm. Confirm the database URLs and secret store are local before migrations. These commands target all registered tenants in the configured local platform.

```powershell
docker compose up -d platform-db redis
pnpm db:generate
pnpm --filter @smart-school/database-clients build
pnpm exec prisma migrate deploy --config prisma.platform.config.ts
pnpm exec prisma migrate deploy --config prisma.school.config.ts
pnpm db:migrate:schools
$env:NODE_ENV='development'
node apps/api/scripts/seed-transport.mjs --local-demo --crew
$env:TRANSPORT_SIMULATION='true'
pnpm dev:api
```

Open separate terminals for the following commands.

```powershell
pnpm --filter @smart-school/web exec ng serve --port 4200
pnpm --filter @smart-school/school-lite exec ng serve --port 4300
pnpm --filter @smart-school/mobile exec ng serve --port 8100
```

1. In [Super Admin](http://localhost:4200/) open Schools, select Green Valley and open Modules. Enable Student transport and the applicable tracking features. The plan and school access policy must permit them.
2. Open [School Admin](http://green-valley-school.localhost:4300/school/transport). Register the vehicle with its capacity. Link a staff member with a valid licence under Drivers. Create stops and a route, then select an eligible conductor.
3. Assign the student for the correct academic year. Review the fare before saving. The student profile links back to the allocation.
4. Schedule a trip for today. Follow the [driver](DRIVER_APP_GUIDE.md) and [parent](PARENT_TRACKING_GUIDE.md) guides. Resolve every rider before completion.
5. In Reports, download seat allocation as Excel or CSV. Print uses the browser’s print dialog.


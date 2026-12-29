# Local website fixtures

Only run against a verified disposable development instance. The lab context checks the local target and Docker PostgreSQL identity. The verified instance used localhost port 15432 and smart_school_platform. Never copy the local credential file to a server.

## Provision

Run the [migration and client generation](WEBSITE_DATABASE.md) first. From the repository root use

```powershell
docker compose up -d platform-db redis
pnpm --filter @smart-school/worker build
pnpm --filter @smart-school/api build
Push-Location apps/api
node scripts/seed-builder.mjs --local-test
Pop-Location
```

The script creates separate demo school identities, verified local hostnames and databases through the worker provisioner. It preserves previously seeded sites. Similar names can exist in other local fixtures, so identify the target by hostname. The builder-content script supplies fictional records in English and Hindi. Starter trees are defined independently in starter-layouts.mjs. The builder-photos helper reuses stock images from repository history or retrieves them from Unsplash. Check image rights before using demo assets in a real publication.

| Host | Starter | Screenshot |
|---|---|---|
| [Green Valley School](http://greenvalley.localhost:4201/) | Academic Excellence | [View](website-builder/greenvalley.png) |
| [Sunrise Public School](http://sunrise.localhost:4201/) | International Academy | [View](website-builder/sunrise.png) |
| [Little Stars School](http://littlestars.localhost:4201/) | Little Learners | [View](website-builder/littlestars.png) |
| [Delhi Smart Academy](http://delhismart.localhost:4201/) | Digital Campus | [View](website-builder/delhismart.png) |
| [Green Earth Academy](http://greenearth.localhost:4201/) | Green Campus | [View](website-builder/greenearth.png) |

Each seed includes five banners, eight main links, ten submenus, three footer links, ten pages, homepage content, five gallery albums, 30 gallery images, ten each of events, notices and faculty records, eight facilities, five testimonials, five achievements, five downloads and ten enquiries. Browser tests can add uploads and submissions.

## Local sign-in

- Super Admin uses builder-admin@example.test and the admin entry.
- Each School Admin uses `<slug>-admin@example.test` on its own domain, for example `greenvalley-admin@example.test` or `cinematic-lab-admin@example.test`. Fresh fixtures use the school password entry.

Read the generated passwords locally with `Get-Content "$HOME\.smart-school-builder-local.json"`. Keep them outside Git. If the file is missing for an existing database, use the authorized password reset flow. Do not assume a newly generated file matches existing hashes.

## Run locally

Run each command in a separate terminal from the repository root with the project's Node 24 and pnpm environment active. Adjust the extra allowed origin if using the default port 4200.

```powershell
$env:CORS_ORIGINS='http://localhost:4200,http://localhost:4201,http://localhost:4300'
pnpm dev:api
```

```powershell
pnpm --filter @smart-school/web exec ng serve --port 4201
```

```powershell
pnpm dev:school-lite:local
```

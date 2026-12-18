# Platform database and migration

[Forward migration](../database/platform/prisma/migrations/20261218123000_builder/migration.sql) was applied to the local development platform database. Each school retains its existing operational database. Website records belong to the platform database and use school references.

| Record | Purpose |
|---|---|
| WebLayout | Library identity and archive state |
| WebLayoutVersion | Immutable design revision |
| WebsiteDesignChange | Assignment history by school, version and actor |
| Website | Existing draft/live content, nullable assignedTemplate and draftDesign/liveDesign JSON |
| WebsiteVersion | Content and design snapshot at publication |
| WebsiteAsset and WebsiteEnquiry | Tenant media and visitor submissions |

## Applying to another environment

Back up the platform database and assets. Confirm the target, review outstanding migrations and rehearse against a restored copy. From the repository root run

```powershell
pnpm exec prisma migrate status --config prisma.platform.config.ts
pnpm exec prisma migrate deploy --config prisma.platform.config.ts
pnpm db:generate:platform
pnpm --filter @smart-school/database-clients build
```

Deploy the API and both Angular clients with compatible registry versions. Check one legacy site and one assigned site. Demo seeding is a separate local-only operation. To undo an editorial change use [version restoration](WEBSITE_PUBLISHING.md). For a failed database deployment restore the verified backup with matching binaries after accounting for writes since backup. No automatic down migration is supplied.

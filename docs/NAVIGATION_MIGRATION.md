# Development migration

Verify the platform database target and back up the database before deployment. The tested environment used local Docker PostgreSQL on port 15432. Run from the Smart-School root with Node 24 and pnpm.

```powershell
pnpm db:generate
pnpm --filter @smart-school/database-clients build
pnpm exec prisma migrate status --config prisma.platform.config.ts
pnpm exec prisma migrate deploy --config prisma.platform.config.ts
pnpm exec prisma migrate status --config prisma.platform.config.ts
```

Review all pending migrations before deploy. The migration inserts revision 1 with 61 menu entries, 17 roots and 44 descendants. The [inventory](NAVIGATION_INVENTORY.md) and apps/api/scripts/navigation-inventory.json record the original mapping. No separate seed is needed to display the original menu. Deploy API before clients. Confirm a school session can read the sidebar.

## Optional local fixtures

Only on the verified local development cluster with BASIC, STANDARD and PREMIUM plans and the original permission catalog, run

```powershell
pnpm --filter @smart-school/worker build
Push-Location apps/api
try { node scripts/seed-navigation.mjs --local-test } finally { Pop-Location }
```

This provisions three test schools and creates local credentials. The browser edits documented in the [guide](SUPER_ADMIN_MENU_MANAGEMENT_GUIDE.md) are separate. Do not reseed to undo a configuration change. Check history and reapply a known configuration as a fresh revision. For an application rollback, restore the previous clients and API together and retain the additive tables. Never reset existing school databases.

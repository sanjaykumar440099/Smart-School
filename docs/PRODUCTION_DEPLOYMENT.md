# Smart School production deployment

**Current state** — Staging exercises passed locally. Initial SSH inventory and read-only preview completed. Managed deployment setup and local migration reconciliation are pending. No production release has been authorized.

## First setup

1. Read [Server setup](SERVER_INITIAL_SETUP.md) and [Configuration](DEPLOYMENT_CONFIGURATION.md). Inventory the live installation with the operator before changing any server files.
2. From the repository root run these checks in PowerShell.

```powershell
node -v
pnpm -v
git status --short
pnpm deploy:init
node --test deployment/tests/safety.test.mjs
pnpm deploy:staging
```

3. Complete deployment/config/deployment.env. Keep DRY_RUN=true. Test the SSH wrapper and full switch against a private replica of the existing Compose server before authorizing live changes.
4. Run the read-only commands.

```powershell
pnpm deploy:check
pnpm deploy:status
$env:DEPLOY_ACTION = 'production'
pnpm deploy:preview
```

5. Review deployment/reports/deployment-preview.md and the JSON reports. Compare Git revision, file manifest, protected mounts, database identity, pending migrations and enabled columns. Investigate each conflict. An unmanaged previous image has no comparable file manifest. The preview builds locally and reads server state. It never installs software on production.
6. For the first data transfer review [database policy](DATABASE_SYNC_POLICY.md) separately. A populated school system requires a merge. A blank PostgreSQL cluster needs separate provisioning. This workflow expects an existing healthy API, worker and database.
7. After explicit approval of that exact action, checksum and data plan, set DRY_RUN=false in the private configuration. Set the reviewed digest in this session only.

```powershell
$env:DEPLOY_APPROVAL = '<reviewed SHA-256 digest printed by preview>'
pnpm deploy:production
Remove-Item Env:DEPLOY_APPROVAL
pnpm deploy:verify
pnpm deploy:history
```

Restore DRY_RUN=true. Never pipe the generated digest directly to a write command. Each new preview generates a fresh artifact. The execution reuses precisely those verified bytes. A subsequent release requires a new preview and digest.

## Other commands

Set DEPLOY_ACTION to the suffix before previewing each separate action. Use the matching pnpm command after review.

| Command | Scope |
|---|---|
| deploy:backend | API and worker only. Pending schema blocks activation |
| deploy:schema | Approved Prisma migrations only |
| deploy:data | Reviewed master records only |
| deploy:initial | Initial approved records and activation. Nonempty application tables block this action |
| deploy:backup | Encrypted image and database archives |
| deploy:rollback | Reload a reviewed compatible previous image |
| deploy:cleanup | Only verified inactive managed releases |
| deploy:status | Current containers and migration counts |
| deploy:history | Local execution history |
| deploy:verify | Current health, unfinished migrations and server smoke probes |

After any failure inspect the timestamped reports and [troubleshooting guide](DEPLOYMENT_TROUBLESHOOTING.md). Exit 1 indicates a blocked or failed workflow, including a rolled back deployment. Exit 2 flags cleanup after a healthy switch.

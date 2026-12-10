# Smart School

Smart School is a single-codebase, multi-school SaaS platform. The platform database stores schools, domains, identity, branding, subscriptions, and provisioning state. Each school receives a separate PostgreSQL database for its operational data.

## Local development

Use Windows PowerShell from the repository root:

```powershell
fnm use 24.20.0
if (-not (Test-Path -LiteralPath '.env')) { Copy-Item -LiteralPath '.env.example' -Destination '.env' }
$newHexSecret = {
    $bytes = New-Object byte[] 32
    $random = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $random.GetBytes($bytes); [BitConverter]::ToString($bytes).Replace('-', '').ToLowerInvariant() }
    finally { [Array]::Clear($bytes, 0, $bytes.Length); $random.Dispose() }
}
$databasePassword = & $newHexSecret
$redisPassword = & $newHexSecret
$jwtSecret = & $newHexSecret
$encryptionBytes = New-Object byte[] 32
$random = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $random.GetBytes($encryptionBytes); $secretStoreKey = [Convert]::ToBase64String($encryptionBytes) }
finally { [Array]::Clear($encryptionBytes, 0, $encryptionBytes.Length); $random.Dispose() }
$backupBytes = New-Object byte[] 32
$random = [Security.Cryptography.RandomNumberGenerator]::Create()
try { $random.GetBytes($backupBytes); $backupKey = [Convert]::ToBase64String($backupBytes) }
finally { [Array]::Clear($backupBytes, 0, $backupBytes.Length); $random.Dispose() }
$envText = [IO.File]::ReadAllText((Resolve-Path -LiteralPath '.env'))
$envText = $envText.Replace('replace-with-a-random-local-password', $databasePassword)
$envText = $envText.Replace('replace-with-a-different-local-password', $redisPassword)
$envText = $envText.Replace('replace-with-at-least-32-random-bytes', $jwtSecret)
$envText = $envText.Replace('replace-with-a-different-32-random-bytes', (& $newHexSecret))
$envText = $envText.Replace('replace-with-base64-encoded-32-byte-key', $secretStoreKey)
$envText = $envText.Replace('replace-with-a-different-base64-encoded-32-byte-key', $backupKey)
[IO.File]::WriteAllText((Resolve-Path -LiteralPath '.env'), $envText, (New-Object Text.UTF8Encoding($false)))
$databasePassword = $redisPassword = $jwtSecret = $secretStoreKey = $backupKey = $envText = $null
pnpm install
docker compose up -d
pnpm db:generate
pnpm exec prisma migrate deploy --config prisma.platform.config.ts
pnpm exec prisma migrate deploy --config prisma.school.config.ts
```

The development Compose file publishes PostgreSQL on `127.0.0.1:55432` and Redis on `127.0.0.1:6379`. Override those ports in the ignored root `.env` if needed. The API expects a 32-byte-or-longer `JWT_ACCESS_SECRET` and a `PLATFORM_DATABASE_URL`; never commit `.env`.

Set an initial Super Admin identity in the root `.env`, then seed it once:

```powershell
$env:SUPER_ADMIN_EMAIL = Read-Host 'Super Admin email'
$securePassword = Read-Host 'Initial password (16 characters or more)' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
try {
    $env:SUPER_ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    pnpm --filter @smart-school/api seed:admin
}
finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    Remove-Item Env:\SUPER_ADMIN_EMAIL, Env:\SUPER_ADMIN_PASSWORD -ErrorAction SilentlyContinue
}
```

Use the Node version declared in `.node-version` (`fnm use 24.20.0`) before installing or running commands. Start the apps in separate PowerShell windows:

```powershell
pnpm dev:api
pnpm dev:web
pnpm dev:mobile
pnpm dev:worker
```

`apps/web` is the school administration web app; `pnpm dev:web` runs Angular's `ng serve` at `http://localhost:4200`. `apps/mobile` is the separate Ionic app for parents and teachers; `pnpm dev:mobile` runs `ionic serve` at `http://127.0.0.1:8100`. The mobile app currently includes the parent family portal plus teacher attendance, homework/submission review, and exam mark entry. Both dev servers proxy `/api` to the same API at `http://localhost:3000`; interactive OpenAPI docs are at `http://localhost:3000/api/docs`.

School sign-in resolves the tenant from the verified school hostname. For local browser sign-in, open the mobile app on that same hostname (port `8100`) and make sure the hostname resolves to this computer; a local hosts-file entry can point it to `127.0.0.1`. A Teacher account needs an active Teaching staff profile with the same email, plus subject/class assignments, before the school admin adds the Teacher membership. Parent accounts continue to use the school's existing guardian-linking flow. Android native project generation is a later step; `ionic serve` is the browser preview.

## Useful commands

```powershell
pnpm db:generate
pnpm build
pnpm lint
pnpm test
pnpm verify:provisioning
docker compose ps
```

`pnpm verify:provisioning` requires the API and worker to be running. It creates a temporary school, verifies the isolated database migration and encrypted credentials, then removes its temporary platform user, school, database, and role.

Encrypted development database backups use AES-256-GCM and a key kept separately in `.env`. Keep a copy of `BACKUP_ENCRYPTION_KEY` in a secure password manager; backups cannot be restored without it. Backups are written under the ignored `backups` directory:

```powershell
pnpm db:backup smart_school_platform
$backup = Get-ChildItem backups\smart_school_platform-*.ssbak | Sort-Object LastWriteTime -Descending | Select-Object -First 1
pnpm db:restore $backup.FullName restore_platform_check
```

Restore always creates a new database whose name starts with `restore_`; it removes that database if decryption or restore fails. Production backups still need an off-host destination and managed key storage/rotation.

The school dashboard uploads logos through an authenticated endpoint. Images are limited to 3 MB, checked for raster format and dimensions, decoded and normalized to WebP, and stored under a school-specific object key. Local development writes to ignored `.local-assets/`; production requires `ASSET_STORAGE_DRIVER=s3`, an S3-compatible bucket, and a public CDN/base URL. Use a private bucket with a CDN origin policy and TLS in production. S3 credentials can come from the runtime identity provider, or from `S3_ACCESS_KEY_ID` and `S3_SECRET_ACCESS_KEY` in the deployment secret store.

The Phase 1 foundation includes platform and school admin sign-in with rotating refresh tokens, school registration, an independent-database provisioning worker, DNS TXT domain verification, verified-domain tenant branding lookup, school-scoped RBAC, branding settings and asset upload, foundation dashboards, health endpoints, request validation, rate limiting, Swagger, and encrypted local backup/restore tooling. Production secret-manager integration, complete administration workflows, and production backup scheduling/off-site retention remain in the Phase 1 work queue.

See the [module status and roadmap](docs/architecture/module-status.md) for completed features, partial foundations, external setup requirements, and pending school-management phases. A formatted [DOCX copy](docs/architecture/module-status.docx) is available for sharing.

Regenerate the DOCX after editing the Markdown source with Python 3:

```powershell
python scripts/generate-module-status-docx.py
```

## Repository layout

- `apps/mobile` â€” separate Ionic/Angular parent and teacher app (`ionic serve`)

- `apps/web` — Angular web administration with Bootstrap and runtime English/Hindi UI
- `apps/api` — NestJS platform API
- `apps/worker` — background job process
- `packages/database-clients` — shared generated platform and school Prisma clients
- `database/platform/prisma` — central SaaS schema and migrations
- `database/school/prisma` — per-school schema and migrations
- `infrastructure` — Docker, Nginx, monitoring, and deployment configuration
- `docs` — architecture and operations notes

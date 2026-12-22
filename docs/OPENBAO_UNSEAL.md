# OpenBao recovery before a release

The production API and worker use HTTPS and the OpenBao AppRole mounts. The platform database URL and the deployment SSH key are independent of OpenBao. PostgreSQL readiness alone cannot confirm access to tenant databases.

## Authorized key holders

Use a private, interactive terminal without session recording. Each authorized custodian should enter their own distinct share. Do not send a share in chat, put it on a command line, print it, or store it in a deployment file. No root token is required.

From PowerShell on the authorized deployment workstation run

```powershell
ssh -t -o StrictHostKeyChecking=yes -o IdentitiesOnly=yes -i "$HOME\.ssh\school_erp_deploy" root@203.57.85.245
```

On the server check the current state

```bash
docker exec smart-school-openbao bao status
```

The verified deployment uses OpenBao 2.7.3, Raft and Shamir with three shares and threshold two. Exit status 2 means sealed. If already unsealed, skip key entry. If uninitialized, migrating, or unexpectedly different, stop and contact the system owner.

When sealed, run the following once per missing share. Wait for the hidden prompt before typing. At 0/2 two holders must participate. At 1/2 only one more distinct share is required.

```bash
docker exec -it smart-school-openbao bao operator unseal
```

Verify after each share. Stop when Sealed is false.

```bash
docker exec smart-school-openbao bao status
exit
```

The container already sets BAO_ADDR and BAO_CACERT. Do not use TLS bypass flags, reinitialize, reset the unseal process, rekey or restart the service.

## Read-only follow-up

Keep DRY_RUN=true. From Smart-School with the project Node and pnpm versions, use the current verified staging artifact.

```powershell
pnpm deploy:check
pnpm deploy:verify
node deployment/tests/rollback.mjs
$env:DEPLOY_STAGED_TAG = (Get-Content deployment/reports/staging.json -Raw | ConvertFrom-Json).tag
$env:DEPLOY_ACTION = "production"
pnpm deploy:preview
if ($LASTEXITCODE -eq 0) { node deployment/tests/preview-report.mjs }
```

Inspect the new blocked array, tenant credential checks, recovery archive checksums and production service state before requesting approval. Never authorize from a previous fingerprint. No command in this guide activates a release.

[OpenBao unseal command](https://openbao.org/docs/commands/operator/unseal/) · [Seal concepts](https://openbao.org/docs/concepts/seal/)

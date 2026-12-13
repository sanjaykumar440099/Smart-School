# OpenBao secret-store integration

The API and Worker use `@smart-school/secret-store` through `createSecretStore()`. Local development defaults to encrypted filesystem storage (`SECRET_STORE_DRIVER=local`); production requires `SECRET_STORE_DRIVER=openbao`. The API and Worker use distinct OpenBao AppRoles. The API role needs KV v2 read only; Worker needs read/create/update plus delete on the KV v2 data endpoint. The data endpoint's DELETE operation soft-deletes the current version; do not grant metadata delete/destroy permissions.

## OpenBao settings

- Version: 2.7.3; KV v2 mount: `smart-school`.
- Internal HTTPS address: `https://openbao:8200`.
- Compose mounts the public CA certificate at `/run/secrets/openbao_ca.crt` and sets `NODE_EXTRA_CA_CERTS` before Node starts. The adapter requires a readable PEM certificate file, rejects non-HTTPS URLs and insecure TLS settings, and uses Node's normal certificate verification.
- Mount each workload's RoleID and SecretID as separate read-only files. Configure `OPENBAO_ROLE_ID_FILE` and `OPENBAO_SECRET_ID_FILE` to those paths.
- Configure `OPENBAO_ADDR`, `OPENBAO_KV_MOUNT`, `OPENBAO_TIMEOUT_MS`, and `OPENBAO_MAX_RETRIES`.
- AppRole policy issues 1-hour tokens with a 4-hour maximum and SecretIDs expiring after 30 days. SecretIDs are delivered by the deployment secret manager, not committed.

The policies attached to those AppRoles should be scoped to the school-secret prefix. Example HCL capability blocks:

```hcl
# API AppRole: read only
path "smart-school/data/schools/*" {
  capabilities = ["read"]
}

# Worker AppRole: KV v2 create, read, update, and soft-delete
path "smart-school/data/schools/*" {
  capabilities = ["create", "read", "update", "delete"]
}
```

Configure the AppRoles with `token_ttl=1h`, `token_max_ttl=4h`, and `secret_id_ttl=720h`. Do not grant `delete` or `destroy` on `smart-school/metadata/...`; metadata deletion permanently removes versions.

KV v2 secret data uses `PUT` and `GET /v1/smart-school/data/schools/<sha256(reference)>`; soft deletion uses `DELETE` on that same data endpoint. The metadata endpoint is never used, avoiding permanent secret destruction. References are hashed using SHA-256 and are never placed in OpenBao paths in clear text. Redirects are rejected so AppRole tokens are never forwarded to another endpoint. A 401 or 403 triggers at most one controlled token refresh and operation retry; a repeated 403 is reported as permission denied.

## Production Compose preparation

`docker-compose.prod.yml` mounts these host paths read-only at runtime:

- `/srv/smart-school/infrastructure/openbao/tls/ca.crt` to `/run/secrets/openbao_ca.crt` in both containers
- `/etc/smart-school/secrets/api-role-id` to `/run/secrets/openbao_api_role_id` and `api-secret-id` to `/run/secrets/openbao_api_secret_id`
- `/etc/smart-school/secrets/worker-role-id` to `/run/secrets/openbao_worker_role_id` and `worker-secret-id` to `/run/secrets/openbao_worker_secret_id`

Provision these files through protected host secret management; do not put real credentials or CA files in Git. The `.dockerignore` excludes `.env` files (except `.env.example`), OpenBao infrastructure and runtime data, backups, role/SecretID files, private key formats, root tokens, unseal material, and recovery files from the image build context. Containers run as the non-root `node` user. Never mount an OpenBao root token, unseal keys, CA private key, or OpenBao storage into application containers.

The Compose services attach to `smart-school-network`; the OpenBao service is externally managed and must be reachable at `https://openbao:8200`. Compose mounts only the public CA and each service's own AppRole credentials; it does not provision or initialize OpenBao.

## Provisioning retry consistency

The Worker acquires a PostgreSQL advisory lock keyed by school ID before reading or changing its database credentials, serializing duplicate jobs across Worker processes without schema changes. It then checks a temporary pending secret reference and the stable reference. Existing stable credentials are reused without password rotation. For initial creation or recovery, it stores new credentials under a pending reference before changing PostgreSQL, applies the password and database ownership idempotently, writes the stable reference, and finally soft-deletes the pending reference. Retries can replay an interrupted change and promote credentials even if the stable write had an ambiguous result. OpenBao PUTs are never blindly retried. If OpenBao is unreachable after a pending secret is written, the job remains retryable and the next attempt resumes using that pending value. A pending record may remain if cleanup fails; it is safe to replay and removed on the next successful attempt.

## Operational notes

Local encrypted-store reads normalize missing files to `NOT_FOUND`, matching OpenBao behavior and allowing provisioning recovery to use the same missing-secret branch. Local tenant migration and provisioning verification scripts select the same factory, so production execution requires the Worker's write-capable AppRole. Keep the API AppRole read-only. Do not put credentials in `.env`; use mounted files in production. OpenBao endpoint errors are sanitized; policy denial, TLS verification failure, timeout, missing credentials, missing value, redirects, and upstream outage have distinct error codes.

# Private deployment configuration

Run pnpm deploy:init once. It preserves an existing deployment/config/deployment.env. Use forward slashes for Windows file paths. No database passwords or API tokens belong in this file.

| Variables | Value |
|---|---|
| PROD_SERVER_HOST, PROD_SERVER_PORT, PROD_SERVER_USER | Operator-approved SSH endpoint and user |
| PROD_SSH_KEY_PATH, PROD_KNOWN_HOSTS_PATH | Absolute protected local paths |
| PROD_MACHINE_ID | Verified 32 hexadecimal digits from the target /etc/machine-id |
| PROD_APP_ROOT, PROD_BACKUP_PATH | Existing physical Linux directories without symlinks |
| PROD_NGINX_INCLUDE | Dedicated upstream server directive file |
| PROD_API_URL | HTTPS origin only, without /api/v1 or a trailing slash |
| BACKUP_KEY_FILE | Server-only passphrase file with mode 0400 or 0600 |
| LOCAL_DB_CONTAINER, LOCAL_DB_USER, LOCAL_DB_NAME | Local platform PostgreSQL container name, socket role and DB |
| PROD_DB_CONTAINER, PROD_DB_USER, PROD_DB_NAME | Corresponding production settings. The container must match Compose platform-db |
| TENANTS | JSON array of objects with id, local and remote. Supply every registered school UUID and both database names |
| SMOKE_DIRECTORY | Restricted server directory of read-only request specifications |
| MIN_FREE_MB, HEALTH_CHECK_RETRIES, HEALTH_CHECK_INTERVAL_SECONDS | Disk floor and verification budget |
| SYNC_BATCH_SIZE | Rows per page and write transaction |
| INCLUDE_INDEX | false selects HEAD. true selects the Git index. Review git diff --cached first |
| DRY_RUN | Only the literal false allows an approved action |

Use separate PostgreSQL clusters. Socket authentication must work without prompting. Grant inventory, dump and pg_control_system access through the database administrator. Provide only approved DML permissions. Migrations run from a one-off Compose worker using its existing protected platform connection and OpenBao school credentials. Preview checks ownership, metadata and database identity. A sealed secret store prevents activation. Do not expose port 5432 publicly.

Create one protected file per name in deployment/config/health-checks.json. First line is an authorized GET path beginning with /, remaining lines are HTTP headers, one per line. Use a verified tenant Host and dedicated read-only account. Supply a small known image for media. Authenticated requests and public probes must return 200 without redirects or side effects. Without an Authorization header, protected route checks expect 401 and test the access guard only. Keep these files private. Never point checks at login, OTP, message, payment or administrative write routes.

The two retention values describe operational targets. Rotation is manual pending approval of an off-server recovery policy.

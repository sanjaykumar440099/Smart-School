# Encrypted recovery archives

Each managed backup directory holds a compressed image, the image ID, a custom-format pg_dump per mapped database, encrypted archive checksums, a plan and verification evidence. Dumps include migration records and ordinary schema objects. Each database has its own snapshot. PostgreSQL roles, cluster-wide settings, keys, environment, S3, OpenBao and Redis require separate protected backups. Preserve a second off-host copy and test access to the escrowed key.

For a recovery rehearsal copy one verified directory to an isolated host. Verify all checksums against independently retained manifests before decrypting. Use Bash with pipefail, the actual archive and passphrase paths, and a newly created disposable database with no production access.

```bash
set -euo pipefail
openssl enc -d -aes-256-cbc -pbkdf2 -iter 300000 -pass "file:$KEY" -in "$ARCHIVE" | pg_restore --list >/dev/null
openssl enc -d -aes-256-cbc -pbkdf2 -iter 300000 -pass "file:$KEY" -in "$ARCHIVE" | pg_restore --exit-on-error --no-owner --no-acl --dbname="$EMPTY_REHEARSAL_DATABASE"
```

Compare constraints, migrations, counts, referential checks and application reads. Retain at least the last three compatible images and fourteen days of dumps, including the latest verified set regardless of age. Rotation is deliberately manual. Never restore over production automatically.

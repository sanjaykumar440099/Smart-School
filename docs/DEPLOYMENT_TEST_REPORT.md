# Deployment verification — 21 December 2026

Local backend revision 8ba9efc016. The staged artifact was erp-1797829975073-8ba9efc016.tar.gz, 380858752 bytes. Its independent SHA-256 matched the Node report.

```
54e5e88d50f0e13699b2efd2e536f7d02a2257ee6d30c69369026615472160d8
```

The first Linux compilation passed lint, 109 API and 11 worker unit tests. Both e2e suites exited successfully. pnpm deploy:staging exited zero with 18 checkpoints. Six additional safety tests passed. PostgreSQL 18.7 replay matched the local platform catalog and all 32 platform migration checksums. The isolated school DB applied 25 migrations.

| Scenario | Observed in isolated Docker staging |
|---|---|
| 1–2 | Empty databases initialized, API readiness passed and worker ran. A file from the old container was absent from the replacement |
| 3–4 | Two pending synthetic Prisma migrations added a table and nullable column. Existing row remained |
| 5–9 | Approved insert, update, no-op, target-only row and conflicting edits behaved as expected |
| 10 | Three sentinel files survived across containers sharing a disposable volume |
| 11–12 | Failed container isolated. Nginx switched traffic and the test harness switched back to the healthy previous API |
| 13 | Encrypted pg_dump round trip matched the initial bytes. Restored an isolated DB and compared catalog, counts, migration history and FK metadata |
| 14 | Removed a stopped labeled staging container and rejected an unmanaged target |
| 15–16 | Duplicate sync preserved xmin. Concurrent directory and duplicate name attempts failed |

The first restore comparison exposed PostgreSQL rewriting two varchar array expressions. After narrowly normalizing those equivalent casts the repeated check passed.

These tests use local private Docker networks and synthetic data. They do not exercise the entire SSH wrapper, the actual production Compose override, external OpenBao, S3, all production smoke endpoints, production script failure traps, image backup reload or off-site recovery. The documented host rejected key authentication. deploy:preview exited 1 for incomplete server settings. No live deployment or production data transfer ran.

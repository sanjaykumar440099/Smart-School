# Operations checklist

| Symptom | Action |
|---|---|
| Missing environment keys | Run deploy:init, fill only verified values, rerun deploy:check |
| SSH permission denied | Confirm a restricted key is authorized and available to OpenSSH. Password prompts are disabled |
| Host key mismatch | Stop and reconcile fingerprints independently |
| Unmapped school | Compare platform School.id, databaseName and SchoolDatabaseMetadata.schoolId in the corresponding cluster |
| Drift | Review failed or changed migration files and catalog differences before any schema action |
| Digest mismatch | Regenerate and review the preview. Never reuse a stale approval |
| Lock exists | Check the owner ID, operator, SSH activity, active migrations and containers. After proving no process remains, archive the incident and remove only the owner file and empty lock directory |
| Cleanup partial | Keep serving the healthy release. Inspect writable changes and backup evidence. Re-preview cleanup after resolving them |
| Unknown operation outcome | Check deployment-state/current, previous, *.result, running containers, Nginx upstream and verified backups before retry |

Local reports are in deployment/reports with per-run subfolders. Inspect Docker and Nginx diagnostics directly on the host. Avoid copying raw logs, .env, database rows or access headers into deployment reports.

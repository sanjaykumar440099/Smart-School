# Application recovery

Before the traffic switch a failed build, upload, migration or health check leaves existing traffic in place. A failed candidate after worker handoff triggers recovery through the previous worker and upstream. Check deployment-state for the release result. A failed SSH connection can leave the operation indeterminate. Verify the actual upstream, both workers and pending containers before resuming.

For application rollback establish compatibility with the current schema, verify the backup ID recorded in deployment-state/previous, then set DEPLOY_ACTION=rollback, run pnpm deploy:preview, review the plan and supply the approved digest for pnpm deploy:rollback. The command expects a reachable installation. For an outage use the supervised procedure below.

1. Freeze releases. Record the current upstream file, existing image IDs, running containers and recent database writes.
2. If the previous compatible API still exists, verify its health on loopback. Otherwise validate the previous backend.enc checksum, decrypt with the documented backup options and pipe gzip -dc into docker image load. Match the loaded image ID to the manifest before using a reviewed Compose override.
3. Stop the failing worker, restore exactly one compatible worker, test the upstream configuration and reload Nginx. Reconcile the state marker only after verification.
4. Run health and read-only smoke checks. Escalate schema incompatibilities to the DBA. Prefer forward repair. Require a separate recovery decision for any database restore.

# Deployment implementation status

- [x] 1. Inspected local Git, NestJS, Node 24.20, pnpm 12.27, Prisma 7, Compose, migration chains, seed utilities, existing backup scripts, worker provisioning and scheduled reports. No tracked CI pipeline or Nginx site was found.
- [x] 1. Verified Ubuntu 24.04.5, running API and worker images, mount destinations, Nginx direct upstream, PostgreSQL identity and HTTPS readiness using the new SSH key.
- [x] 2. Added project-level agent and validated TOML. Codex 0.179.0-alpha.5.1 config/read passed but did not enumerate the agent. Interactive discovery remains unverified.
- [x] 3–4. Created CLI commands, template and strict SSH transport. Live SSH authentication verified.
- [x] 5–7. Added encrypted archive procedures, schema replay, inventory, conflict detection and two reviewed transfer adapters.
- [x] 8–11. Added fresh image packaging, digest validation, upstream switching, health gates, conservative cleanup and recovery code.
- [x] 12. Ran local Docker staging checks documented in DEPLOYMENT_TEST_REPORT.md.
- [ ] 12. Rehearse full production shell against a replica, including backup reload, failed worker and smoke failure, SSH interruption and cleanup.
- [x] 13. Added operating guides and test report.
- [x] 14. Generated read-only deployment/reports/first-production-preview.md and JSON. The production database histories match their clean replays. The report records the outstanding setup and local history checks. A new executable preview is required after remediation.

Remaining scope includes a greenfield cluster bootstrap, any additional approved table adapters, operator-managed archival retention, off-site backup and live topology validation. No operator approval or production write is implied.

## Production preparation on 21 December 2026

The current private report is deployment/reports/release-review.md. The initial SSH and backup prerequisites are resolved. The actual preview was generated with DRY_RUN=true. OpenBao was verified active and unsealed. All four worker database checks passed. Preview 1797844117319-8ba9efc016 reported zero blockers. Production remains on the original release pending explicit approval. To reuse the exact staged image in PowerShell set $env:DEPLOY_STAGED_TAG to the tag in deployment/reports/staging.json and run pnpm deploy:preview. Review the regenerated plan including all blockers and require a new digest. Do not use the old blocked digest.

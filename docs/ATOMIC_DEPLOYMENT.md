# Atomic Docker release

The local build reads allowlisted tracked paths from the approved Git tree into a fresh folder. It builds compile and runtime stages for Node 24 using pnpm 12 with frozen dependencies. Docker may reuse immutable build layers. The worker needs the Prisma toolchain for provisioning. The release retains it separately from production dependencies.

Each preview creates a versioned Docker save archive, gzip stream, SHA-256 and file manifest. SSH carries the verified archive into a private release directory. The server checks the digest and archive paths before Docker load. It never extracts source on the active application.

An exclusive directory lock serializes operations. A new API starts on an alternate loopback port using the existing Compose definition with only the image overridden. Readiness checks run before the worker transition. The old worker stops before its replacement starts. An atomic rename and Nginx reload switch API traffic. The worker transition can briefly pause jobs.

After external health and smoke checks the script records the new current containers, stops the old API and inspects old managed releases. Only stopped, labeled containers with matching names, backup evidence and no unexpected writable changes are eligible. Removal never requests volume deletion. Unknown containers, running releases, previous unmanaged deployments and unverified images stay in place. Archive retention and small manifests are separate from container cleanup.

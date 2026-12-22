# Smart School release tools

Start with [Production deployment](../docs/PRODUCTION_DEPLOYMENT.md) and the [implementation checklist](../docs/DEPLOYMENT_IMPLEMENTATION_STATUS.md). Run commands at the repository root using Node 24.20 and pnpm 12.27. The tools use Node built-ins, Git, tar, Docker Desktop in Linux container mode and OpenSSH.

| File | Responsibility |
|---|---|
| build.mjs and Dockerfile | Select tracked backend files and compile Linux images |
| artifact.mjs | Build, package, hash and upload |
| lib.mjs | Configuration, validated identifiers, processes and SSH |
| database.mjs and plan.mjs | Inventory, migration checksums, isolated replay and tenant checks |
| sync.mjs | Approved fields, business keys and three-way merge |
| deploy.mjs and server.sh | Commands, approvals, encryption, switching and recovery |
| stage.mjs and tests | Disposable containers and safety checks |

No live command is needed to run `pnpm deploy:staging`. It creates private test databases. Keep Docker available and allow space for the compile and runtime images. A fresh clone needs postgres:18.7-bookworm, node:24.20.0-bookworm-slim and nginx:stable-alpine. Test runs leave build images and packages available for inspection. Do not copy deployment/temporary to a server.

Production access, real approvals and private credentials are operator responsibilities. Treat anyone with Docker socket access as a privileged operator.

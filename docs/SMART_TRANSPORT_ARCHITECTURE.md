# Smart transport • development architecture

The Super Admin web app owns the module catalog. School Lite manages vehicle, employee, route and student data. The existing Ionic login routes DRIVER and HELPER to /bus and PARENT to the shared family portal. The Nest API checks the school domain, access token, membership, module and assigned resources before accessing the tenant Prisma client.

```mermaid
flowchart LR
  Admin[School Lite] -->|schedule and allocate| API[NestJS]
  Phone[Ionic driver] -->|authenticated position| API
  Helper[Ionic helper] -->|attendance| API
  API -->|trip, manifest, fix, inbox| DB[(Tenant PostgreSQL)]
  API -->|90 second cache| Redis[(Redis)]
  API -->|Socket.IO change event| Viewer[Parent or fleet map]
  Viewer -->|reauthorized snapshot| API
```

The device pairing subsystem in platform operations remains separate from smartphone ingestion. A future adapter must resolve an authenticated device to its active vehicle and trip, normalize timestamps and deduplicate before sharing the trip pipeline. Device fallback and hybrid arbitration are pending.

See [status](SMART_TRANSPORT_IMPLEMENTATION_STATUS.md), [runbook](TRANSPORT_MANAGEMENT.md) and [test report](TRANSPORT_TEST_REPORT.md).

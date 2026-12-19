# Navigation storage

The platform migration 20261219110000_school_navigation adds two structures. No per-school schema change is required for navigation.

|Structure|Purpose|
|---|---|
|SchoolNavigation, id 1|Current revision, ordered menus and policy in JSONB|
|NavigationRevision|Snapshot per revision with action, reason, actor and time|

Menu.key is stable. A parent key points to a GROUP. Array order defines sibling order. Validation rejects duplicate keys, cycles, missing parents and nesting beyond three levels. Each entry carries labels and descriptions in English and Hindi, presentation flags, type, approved icon and route, module, additional permissions, assignment lists and overrides. See apps/api/src/navigation/models.ts for the exact shape.

Policy.plans maps plan UUIDs to excluded module codes. Policy.schools maps school UUIDs to module decisions. Roles use school-specific UUIDs. The existing membership, permission, subscription and module tables remain authoritative. JSON references are validated by application code, without relational foreign keys inside the JSON. Review mappings when retiring a role or plan.

The controller checks the expected revision when updating. A stale write returns 409. Reload and reconcile edits. History and configuration commit together. All schools share one write revision, so edits to different schools can conflict. Monitor history size and back it up with the platform database.

# School Admin navigation

The old School Lite shell owned the link list, expansion and conditional rendering. [Original inventory](NAVIGATION_INVENTORY.md) records the labels and order. Academics had an accidental dependency on Attendance. It now depends on its own routes.

1. Super Admin edits a draft in apps/web/src/app/features/platform/navigation-management. Its tabs share a page and draft. Preview resolves the draft without saving.
2. The Nest controller in apps/api/src/navigation validates the entire configuration against the platform catalog and approved registry. A single transaction stores the new revision and history.
3. A school session identifies the tenant and membership. The server computes module eligibility and allowed route keys, then applies menu visibility and removes empty branches. Only the effective sidebar is sent to School Lite.
4. School Lite core/navigation maps keys to predefined Angular routes. The school shell and MenuTree, MenuGroup and MenuItem components render the tree, mark active routes and support expanded, compact and mobile navigation.
5. A version check runs while visible at 15-second intervals and on focus. Route checks and protected API calls enforce access separately. The server recomputes permissions without a shared response cache. An unavailable sidebar offers retry or sign-out. It never restores the old fixed menu.

The public website menu, Website Builder layouts and mobile navigation have separate owners. The Website group here links to private CMS screens only. See [permissions](NAVIGATION_PERMISSIONS.md) and [API](NAVIGATION_API.md).

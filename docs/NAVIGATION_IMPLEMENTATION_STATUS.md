# School Admin navigation delivery

[Start in Super Admin](http://localhost:4201/platform/navigation/dashboard) · [Illustrated guide](SUPER_ADMIN_MENU_MANAGEMENT_GUIDE.md) · [Tests, counts and local accounts](NAVIGATION_TEST_REPORT.md)

|Feature|Database|API|UI|Testing|Status|
|---|---|---|---|---|---|
|Dynamic Sidebar|61 migrated entries|Effective tree|School Lite|Three tenants|Verified locally|
|Parent Menus|GROUP|Hierarchy validation|Create and expand|Browser|Verified locally|
|Child Menus|Parent key|Depth and cycle checks|Submenu editor|Browser and unit|Verified locally|
|Drag and Drop|Ordered entries|Revisioned save|Ordering handles|Browser|Verified locally|
|Icon Picker|Icon key|Allowlist|Search and preview|Browser and validation|Verified locally|
|English and Hindi|Paired labels|Both labels|Language switch|Browser|Verified locally|
|Subscription Mapping|Plan exclusions|Effective modules|Plan editor|Upgrade and expiry cases|Verified locally|
|School Overrides|School policy|Override and reset|Schools tab|Reset and isolation|Verified locally|
|Role Permissions|Existing grants|Membership and permissions|Roles tab and action controls|Sample roles|Partial browser coverage|
|Route Registry|Key only|Approved catalog|Static Angular paths|Validation and deep links|Verified locally|
|Backend Authorization|Existing assignments|Role and module checks|Guarded routes|Selected negative requests|Partial endpoint coverage|
|Menu Preview|No write|Draft evaluation|Role, school, language and device|Browser|Verified locally|
|Cache Invalidation|Revision|Effective fingerprint|Focus and polling|Live revocation|Verified locally|
|Audit Logs|Revision snapshots|History and detail|History tab|Seven revisions|Verified locally|

## Operational boundaries

- Applies to authenticated School Lite navigation only. Public website navigation remains independent.
- Existing schools without a subscription retain eligible assigned modules. New module provisioning still belongs in the school workspace. Review plan-wide changes before deployment.
- The client refreshes periodically. Server checks run independently. Static NEW and BETA badges are supported. Live counter badges are outside this implementation.
- Development verification covers selected roles and endpoints. Test production-like scale, competing edits and additional role/action combinations before rollout.

## Technical references

- [Original menu audit and migrated links](NAVIGATION_INVENTORY.md)
- [Architecture](DYNAMIC_SIDEBAR_ARCHITECTURE.md)
- [Database design](NAVIGATION_DATABASE.md)
- [Migration and fixture commands](NAVIGATION_MIGRATION.md)
- [API and Swagger](NAVIGATION_API.md)
- [Role and subscription examples](NAVIGATION_PERMISSIONS.md)
- [Registering another route](ADD_NEW_SCHOOL_ADMIN_MENU.md)

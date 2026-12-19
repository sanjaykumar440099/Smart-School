# Navigation HTTP API

[Swagger UI](http://localhost:3000/api/docs) · [OpenAPI](http://localhost:3000/api/docs/openapi.json) · [Screenshot](navigation-walkthrough/33-swagger.png)

Filter by navigation. Use the appropriate bearer token. All paths below follow /api/v1. The first ten rows use the /platform/navigation prefix and require Super Admin.

|Method|Path|Purpose|
|---|---|---|
|GET, POST|/menus|Read configuration or create draft.item|
|GET|/menus/tree|Read hierarchy|
|GET, PUT, DELETE|/menus/{key}|Inspect, edit or archive|
|PATCH|/menus/{key}/status|Set draft.enabled|
|PUT|/menus/reorder|Save ordered draft.menus and draft.policy|
|GET|/available-routes, /available-icons|Approved choices|
|POST|/preview|School and role UUIDs in school and role, optional plan UUID and draft|
|GET|/audit-logs, /audit-logs/{revision}|History and snapshot|
|GET, PUT|/plans/{plan}|Read or replace plan menu selection via draft.keys|
|GET, PUT|/roles/{role}|Read or replace role menu selection via draft.keys|
|GET, PUT|/platform/schools/{school}/navigation|Read or replace school overrides using draft.menus and draft.policy|
|POST|/platform/schools/{school}/navigation/reset|Clear school exceptions|
|GET|/school-admin/navigation/sidebar|Effective school navigation with a school token and verified tenant host|

Writes require revision, reason (up to 250 characters) and a draft object. Example status request after reading revision 7, using PATCH on the target key

```json
{"revision":7,"reason":"Retire seasonal shortcut","draft":{"enabled":false}}
```

Use an empty draft object for reset. Treat school and plan selection writes as replacements. Preview does not persist. School Lite sends its tenant hostname and may supply ?version= with the last fingerprint. A match returns version only. Otherwise expect tree, allowed, modules, permissions and version.

Check validation errors (400), session and tenant mismatch (401), permission or module denial (403) and concurrent changes (409). Never retry a stale write automatically. The public website navigation endpoint is unrelated.

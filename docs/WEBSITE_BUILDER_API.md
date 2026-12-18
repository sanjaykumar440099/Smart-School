# Website API

[Swagger UI](http://localhost:3000/api/docs) · [OpenAPI JSON](http://localhost:3000/api/docs/openapi.json). Paths below are relative to /api/v1. Use a bearer token for protected calls and the same verified school context used by the app for school requests.

## Super Admin

| Method | Path | Operation |
|---|---|---|
| GET | website-builder/components, website-builder/components/:key, website-builder/categories | Discover variants and rules |
| GET | website-builder/layouts, website-builder/layouts/:id, website-builder/layouts/:id/versions | Library and history |
| POST | website-builder/layouts | Create using name and [design](WEBSITE_LAYOUT_SCHEMA.md) |
| PUT | website-builder/layouts/:id | Send name, design and current layout revision |
| DELETE | website-builder/layouts/:id | Archive |
| POST | website-builder/layouts/:id/duplicate, /validate or /preview | Act on a library entry |
| GET | website-builder/schools, schools/:schoolId/website-layout | Resolve target and history |
| POST | schools/:schoolId/website-layout/preview | Read authorized sample content |
| POST | schools/:schoolId/website-layout/assign or /restore | Pin a layout version to the draft |

The collection and single-key lookup default to the latest version. GET website-builder/components?versions=all includes historical field definitions for editing saved layouts.

For assignment send `{"versionId":"<layout-version-uuid>","revision":2}`. Read the school website revision first. Use zero only for a missing website. Restoration requires a version previously associated with that school.

## School Admin

Use the school/website prefix. GET the root to obtain the current draft and revision. PUT draft accepts `{"revision":2,"content":{...}}` with the entire validated document. POST publish and POST restore/:id take the current revision. GET media lists assets, POST media uploads multipart files and GET media/:id reads a private asset. GET enquiries lists submissions and PATCH enquiries/:id records follow-up.

## Visitors

Under public/website, GET the root, pages/:slug, navigation, events, notices, gallery, sitemap.xml or media/:id. For a separate API origin send the verified website host in the configured tenant context. Image requests can include tenantHost. POST enquiries, contact-enquiry or admission-enquiry for submissions. Use the public form for a working request with name, phone, email and message. Rate limits and spam checks apply.

Invalid designs return 400. Missing authentication or authorization can return 401 or 403. Locked edits are forbidden. Unknown schools and unavailable public records may return 404. On revision conflict reload, reconcile the latest draft and resubmit. Avoid automatic retries of writes.

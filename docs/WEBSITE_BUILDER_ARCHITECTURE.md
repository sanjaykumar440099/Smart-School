# Website builder architecture

The existing Angular web app serves all schools. The school hostname selects the tenant. No per-school application, deployment or source switch is required. A verified domain, DNS, TLS and routing to the shared deployment are still required.

| Owner | Code | Responsibility |
|---|---|---|
| Developer | apps/api/src/website/registry.ts and apps/web/src/app/features/public-website/shared | Versioned component definitions, allowed properties and trusted Angular views |
| Super Admin | apps/web/src/app/features/platform/website-builder | Library, nested rows, layout revisions, preview, locks and school assignments |
| School Admin | apps/school-lite/src/app/features/website-management | Bilingual records, media, preview, publication and enquiry follow-up |
| Public visitor | apps/web/src/app/features/public-website | Published pages, navigation and enquiries |
| API | apps/api/src/website | Tenant resolution, guards, validation, history, media and public responses |

## Request flow

1. Resolve the verified active school domain. Administrative calls also require the appropriate authenticated platform role or school membership.
2. The builder stores a versioned JSON tree. Assignment pins a version and updates the school's draft design. Shared layout edits do not automatically change existing assignments.
3. The CMS updates the school's own collections. The API compares edits against field and block restrictions. A shared collection referenced by several blocks inherits the strictest applicable restrictions.
4. Publication snapshots the school content and design. Public requests read the published projection. Legacy sites without a builder design retain their existing rendering path.
5. Angular walks the tree and loads registered views. Built-in variants share rendering code and CSS. Extensions use a compiled import allowlist. User-supplied executable markup, import paths and arbitrary styles are outside the contract.

## Operations

Public data uses a bounded in-process cache keyed by tenant, revision and date. Publication changes the revision. Multiple API replicas maintain independent caches. Keep public and private media responses separate in any CDN. Supply the correct tenant host for media requests. Never cache authenticated drafts on public paths.

The public app renders on the client. Metadata and the sitemap endpoint are available, but crawlers that require server-rendered HTML need a separate SSR rollout. Review [schema](WEBSITE_LAYOUT_SCHEMA.md), [API](WEBSITE_BUILDER_API.md) and [deployment](WEBSITE_DATABASE.md) before release.

# Smart School website builder · 18 December 2026

The shared application supports editable, versioned school designs. The core draft-to-publication flow was verified locally. This checklist distinguishes implemented flows from remaining acceptance work.

| Phase | State | Evidence |
|---|---|---|
| 1. Architecture audit | Done | [Existing cleanup](WEBSITE_TEMPLATE_CLEANUP.md) and [service boundaries](WEBSITE_BUILDER_ARCHITECTURE.md) |
| 2. Database | Done locally | [Forward migration and client generation](WEBSITE_DATABASE.md) |
| 3. API and Swagger | Implemented | [Endpoint guide](WEBSITE_BUILDER_API.md). Detailed response examples remain incomplete |
| 4. Registry and renderer | Implemented | [Versioned tree](WEBSITE_LAYOUT_SCHEMA.md) and [component generator](WEBSITE_COMPONENT_DEVELOPMENT.md) |
| 5. Visual editor | Partial | [Canvas](website-builder/builder.png), rows, drop targets, properties, locks, preview, history. Desktop drag-and-drop, schematic thumbnails, explicit server save and basic change counts |
| 6. Library | Implemented | 50 built-in variants and one versioned extension listed below. Shared view and styles, lazy extension registry |
| 7. Starter layouts | Done | Five independently editable designs in the database |
| 8. Assignment | Done | Version pinned per school and tested with preserved content |
| 9. School CMS | Partial | [Guide](WEBSITE_CMS_GUIDE.md). Collection editing, media, enquiries, formatting and preview. No general file manager, arbitrary video uploads or free-form HTML authoring |
| 10. Public renderer | Partial | Host-specific content and metadata. Client rendering only. Sitemap coverage for custom routes needs review |
| 11. Publishing | Implemented | [Separate design and content restoration](WEBSITE_PUBLISHING.md) |
| 12. Localization | Partial | English and Hindi records and UI. Some technical labels, accessible names and errors still need translation review |
| 13. Sample data | Done locally | [Five school links and screenshots](WEBSITE_SEED_DATA.md) |
| 14. Testing | Core flows passed | [Browser and automated test scope](WEBSITE_TEST_REPORT.md). Full visual and interaction coverage remains open |
| 15. Documentation | Done | Ten guides in docs. No production deployment performed |

## Component inventory

Each group uses consecutive two-digit suffixes beginning at 01. Rows are structural nodes outside the count.

| Variants per group | Registry prefixes | Total |
|---|---|---|
| 5 | banner | 5 |
| 4 | header, footer | 8 |
| 3 | about, notice, events, gallery | 12 |
| 2 | principal, facilities, statistics, testimonials, faculty | 10 |
| 1 | admissions, contact, enquiry, map, links, downloads, achievements, videos, text, image, button, divider, spacer, accordion, announcement | 15 |

[Builder](website-builder/builder.png) · [CMS](website-builder/cms.png) · [Green Valley](website-builder/greenvalley.png) · [Sunrise](website-builder/sunrise.png) · [Little Stars](website-builder/littlestars.png) · [Delhi Smart](website-builder/delhismart.png) · [Green Earth](website-builder/greenearth.png)

## Premium Cinematic Banner v1

The 51st variant is a standalone extension in the Banner category. Search for Premium Cinematic Banner in the builder, drag it onto the canvas and choose a frame height, image focus, motion and accent color. The component uses the school’s existing Banners collection. A new upload starts private. Add translations, mobile artwork, alt text and an optional call to action, then check visibility and scheduling before publishing. Existing layouts keep their original versions.

[Builder](website-builder/cinematic/builder.png) · [CMS](website-builder/cinematic/cms.png) · [Desktop](website-builder/cinematic/desktop.png) · [Tablet](website-builder/cinematic/tablet-hi.png) · [Mobile](website-builder/cinematic/mobile.png)

For local testing, run node scripts/seed-builder.mjs --local-test --cinematic-lab from apps/api after building the API and worker. Run node apps/mobile/e2e/cinematic.mjs from the root against ports 3000, 4201 and 4300. This writes only to the dedicated cinematic-lab test site and the platform layout library. It creates a layout, tests multiple uploads through the CMS and publishes through the authenticated school API. Use --capture for screenshots without publishing or --capture --thumbnail to regenerate the WebP preview from the live demo. Do not point the test at production.

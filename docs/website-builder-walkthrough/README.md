# Royal Heritage School walkthrough

The [illustrated guide](../WEBSITE_BUILDER_USER_GUIDE.pdf) follows a headed Chrome session on 18 December 2026. The [edited video](walkthrough.mp4) includes the live recording of the builder and CMS, followed by screenshots for the final steps. The browser recording ended before publication. The numbered PNGs are the original screenshots.

## Local access

- [Super Admin](http://localhost:4201/platform/login) uses builder-admin@example.test.
- [Builder](http://localhost:4201/platform/website-builder) and [saved layout](http://localhost:4201/platform/website-builder?school=greenvalley&layout=royal-heritage-school) require the platform session.
- [School Admin](http://greenvalley.localhost:4300/login) uses greenvalley-admin@example.test. Open [Website Dashboard](http://greenvalley.localhost:4300/school/website/dashboard).
- Development passwords are stored outside the repository in the Windows user profile under .smart-school-builder-local.json. Use the admin and school fields.
- [Public site](http://greenvalley.localhost:4201/) uses the greenvalley demo tenant. The separate green-valley-school tenant was not assigned this layout.

## Verification

| Check | Observed result |
|---|---|
| Design | Saved Premium 1.0, duplicated, reopened and assigned using the UI. [JSON export](../ROYAL_HERITAGE_LAYOUT_CONFIG.json) contains the design only. |
| CMS | Bilingual banner, page, navigation, records, photo and PDF uploads saved through browser controls. Published locally and republished after adding the principal portrait. |
| Inner pages | 24 URLs opened in Chrome with expected English headings and image elements. Hindi persisted from home to admission enquiry. |
| Responsive | No document width overflow at [1920](preview-1920.png), [1366](preview-1366.png), [768](preview-768.png), [390](preview-390.png) and [360](preview-360.png). The mobile menu opened School History. |
| Public images | No missing visible image after scrolling the homepage at desktop and mobile widths. [Desktop](22-final-public-website.png) and [mobile](23-mobile-website-preview.png) full captures. |
| Interactions | Slider arrows, Apply Now, logo return, gallery filter, lightbox open and Escape verified. Sports returned six photographs. |
| Enquiries | Ten new fictional admission submissions plus one general contact submission. Both inboxes checked. The admission inbox already had ten records. |
| Builds | API build TypeScript compilation and production Angular builds for web and school-lite passed. |
| Focused tests | API website 8, web public website and builder 6, school-lite website management 2 passed. This includes retry and cancellation on throttled private previews. |

## Boundaries

The layout library derives the display key from the name. Keep names unique. The school retains its own colours, content, language and media. Parent and student links share the existing login route. Separate portal authentication, every external destination, full linguistic review and production deployment were outside these checks. The demonstration uses public educational social profiles, an illustrative map location and a Bootstrap Icons mortarboard as a stand-in school mark. Replace these before real school use.

Photos use the project's Unsplash collection listed in apps/api/scripts/builder-photos.mjs, an existing campus image and an [illustrative portrait](https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=750&q=85). People pictured do not represent the fictional profiles. Playfair Display licensing accompanies the font files.


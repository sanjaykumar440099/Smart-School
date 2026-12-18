# Adding a versioned Angular block

Run the generator from the repository root with the project Node version.

```powershell
node scripts/new-website-component.mjs campus-news 1 "Campus news" "परिसर समाचार" news
```

1. Choose a stable lowercase key and positive integer version. Supported starter collections are events, notices, faculty, achievements, facilities, news and testimonials. The command rejects an existing component directory. Review both registry files in the diff.
2. Edit apps/web/src/app/features/public-website/shared/extensions/campus-news-v1/block.ts and its separate block.html, block.scss and block.spec.ts. Keep the standalone component inputs view, block and parts. Use scoped selectors, the school theme variables, keyboard-accessible controls, meaningful headings and responsive media.
3. The generated HTML iterates over view().list('news') and uses the view text helper for current-language values. Add a news record to the school CMS to preview it. Use tenant media helpers for images. Avoid embedded school names, external scripts and direct innerHTML.
4. The generator appends metadata to apps/api/src/website/extensions.ts and a lazy import to the web shared/extensions.ts under campus-news@1. The API registry supplies standard field groups title, description, image and url and the shared style schema. The editor uses these groups for locks. For narrower permissions update the API registry's extension mapping, protect both language values and test a forged draft. For a new style add its range or enum to rules, validation and the corresponding renderer binding. Never forward arbitrary CSS.
5. The palette generates a schematic thumbnail from the category. Add a .thumb.news rule to apps/web/src/app/features/platform/website-builder/layout-editor/editor.scss for a distinct miniature. No external thumbnail service is required.
6. Build the API, synchronize the web registry and build both consumers.

```powershell
pnpm --filter @smart-school/api build
node scripts/website-registry.mjs
pnpm --filter @smart-school/web build
pnpm --filter @smart-school/school-lite build
```

7. Restart the API and Angular development servers. Open Website Builder, search for Campus news, insert it, preview both languages and save a new layout. Registration makes it available to Super Admin. Assign and publish explicitly for each school.
8. Keep version 1 registered when adding version 2. The palette offers the latest version for new insertions. Existing blocks resolve the stored key and version. Keep historical loaders and content mappings while published snapshots depend on them.
9. Extend the generated smoke spec to cover translated, empty and long records, missing images and mobile widths. Test protected fields and invalid versions in registry.spec.ts. Run [the browser suite](WEBSITE_TEST_REPORT.md) on a disposable fixture and check an old layout after adding the new version.

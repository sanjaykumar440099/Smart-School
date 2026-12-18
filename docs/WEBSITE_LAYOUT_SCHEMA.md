# Layout contract, schema version 1

The design contains structure. Text, uploaded files and school identity remain in the tenant CMS. A sample body for the design property follows.

```json
{
  "schemaVersion": 1,
  "pages": [{
    "slug": "home",
    "blocks": [{
      "id": "e2463ad1-ff7e-416b-842e-f28c0abf5da2",
      "key": "banner-01",
      "version": 1,
      "style": {"padding": 16, "align": "center"},
      "hide": [],
      "locked": false,
      "editable": ["title", "description", "image", "url"]
    }]
  }]
}
```

Use a unique stable id per node. The registry resolves key and version together. Component version, layout revision, website revision and schemaVersion serve different purposes. Do not increment one to repair a conflict with another.

- Use home for the landing page. The validator limits a design to 100 pages, 300 nodes and depth 5 with root depth 0.
- A row uses key row, version 1, editable [] and parallel columns and widths arrays. For two columns use columns [[], []] and widths [50, 50]. Insert blocks into each inner array. One to six positive integer widths must total 100.
- hide accepts mobile, tablet and desktop. Visibility controls presentation only. Sensitive data must never enter public content.
- Use registry fields for editable. Locking prevents school edits to bound data. Removing a field from editable protects its translated counterpart and can also prohibit inserting, deleting or reordering shared records.
- Styles are validated properties. Examples include padding up to 160, radius up to 120, overlay up to 100, align start/center/end and shadow none/soft/deep. See rules and check in apps/api/src/website/registry.ts for the complete contract.
- Unknown keys, unregistered versions, unsupported properties and invalid widths must be rejected. For complete trees use apps/api/scripts/starter-layouts.mjs.

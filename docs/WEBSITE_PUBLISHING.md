# Publish and restore a school website

| Action | Draft | Public result |
|---|---|---|
| Save a library layout | Creates a library version | Existing assignments stay pinned |
| Assign a version | Replaces the draft design while retaining content | Unchanged |
| Save CMS edits | Updates tenant content subject to locks | Unchanged |
| Publish | Uses the current revision and records a snapshot | The live content and design change together |
| Restore a prior assignment | Returns the draft to a prior design | Unchanged until publication |
| Restore a content version | Copies historical content into the current draft subject to protections | Unchanged until publication |

## Recovery procedure

Record the current revision and preserve pending editorial work. For a full rollback first restore the previous assignment from the school's design history as Super Admin. Reload the CMS, restore the matching content version as School Admin and review the page list, menus, language variants and images. Publish with the fresh revision. For a content-only rollback skip the assignment step.

Validate the public root, a deep link, a media URL and the sitemap from a signed-out session. A rollback does not remove later uploads, enquiry records or audit history. Retain assets needed by earlier versions. Do not restore a whole school database to reverse an editorial change.

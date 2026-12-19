# Adding a School Admin destination

For an existing destination use the [Super Admin guide](SUPER_ADMIN_MENU_MANAGEMENT_GUIDE.md). Only new routes require development.

1. Create a standalone page under apps/school-lite/src/app/features/school with separate TypeScript, HTML, SCSS and spec files. Add English and Hindi page strings.
2. Register a lazy child route under the authenticated school parent. Ensure direct navigation and nested detail URLs resolve to the intended guard key.
3. Add its stable key and relative path to apps/school-lite/src/app/core/navigation/registry.ts. Register matching metadata in apps/api/src/navigation/registry.ts with the minimum module, permission and administrator restriction. Follow the existing students entry. Never evaluate component names, markup or URLs from the database.
4. Apply the school session, module and permission checks to the corresponding Nest handlers. Check tenant ownership in services. Handle read and write capabilities independently. Register any genuinely new grant through the existing role system.
5. Add coverage for denied and allowed requests, nested navigation, both languages and invalid keys. Build and deploy both registries before enabling the menu.
6. Select the destination from available routes in Super Admin, choose the group and icon, configure assignments and preview as two schools and roles. Save with a reason. Confirm both direct access and visible navigation after refresh.

Do not append new links to the Angular shell or rewrite the historical migration.

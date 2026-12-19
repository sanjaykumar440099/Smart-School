# Managing the School Admin sidebar

Open [Navigation Management](http://localhost:4201/platform/navigation/dashboard) with the local Super Admin. This changes authenticated ERP navigation. The school website's public menu has its own editor.

![Navigation dashboard](navigation-walkthrough/01-overview.png)

## Create a group and link

1. Choose **Create menu**. Enter a unique key such as campus-tools-demo, select GROUP and keep the parent at root. Use Campus tools and कैंपस उपकरण as labels. Supply the descriptions in each language.
2. Search the icon picker, choose an approved Bootstrap icon and check the preview. Set visibility and expansion. Limit the example to Navigation Lab C to avoid showing it elsewhere. Choose **Apply to draft**.
3. Choose **Create submenu**. Verify the parent is your new group. Give it a different key, choose ROUTE, select Students and use Student directory and विद्यार्थी निर्देशिका. Keep the admissions requirement. Apply to draft.
4. In ordering, drag the handle to another row to reorder, **Drop inside** a group to nest or use **Root** to move back. Check sibling order and the maximum of three levels.

![Parent editor](navigation-walkthrough/02-parent.png)
![Menu ordering](navigation-walkthrough/04-ordering.png)

## Set access

1. In the school's platform workspace check the module is assigned and enabled. In Navigation Management review module availability. A menu cannot assign an unprovisioned service.
2. In Plans select the desired plan and restrict modules where needed. For a link intended only for a particular plan use the menu plan selection. Check the impact on other subscribers before saving.
3. In Schools select the exact tenant. Hide a menu for presentation or deny the module to restrict access. **Restore defaults** removes school exceptions. Review the draft before saving.
4. In Roles select the school-specific role. Match the intended links to the [granted permissions](NAVIGATION_PERMISSIONS.md). A menu selection never grants a new permission.

![Effective school configuration](navigation-walkthrough/30-effective.png)
![Role selection](navigation-walkthrough/14-role.png)

## Preview and verify

1. In Preview choose school and role. Leave the plan at the actual subscription for a live comparison. Choose another plan only to simulate it. Check Hindi, English, mobile and icons-only views.
2. Review hidden menu diagnostics. Enter a reason, select **Save configuration** and confirm the revision in History. Reload before editing if another administrator saved first.
3. Sign in to [Lab C](http://navigation-c.localhost:4300/login). Expand the group and follow the link. Switch languages, collapse the sidebar, then test at phone width.
4. For a missing item check the parent, archive, visibility, module assignment, subscription dates, plan exclusions, tenant exceptions, role UUID and permission. Refocus the school tab or wait 15 seconds. A failed request requires retry or sign-in. Check the API tenant hostname if the session is rejected.

![Hindi preview](navigation-walkthrough/31-hindi-preview.png)
![Revision history](navigation-walkthrough/32-history.png)
![School sidebar](navigation-walkthrough/09-active.png)
[Hindi](navigation-walkthrough/10-hindi.png) · [Compact](navigation-walkthrough/11-compact.png) · [Mobile](navigation-walkthrough/12-mobile.png)

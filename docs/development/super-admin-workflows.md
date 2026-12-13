# Super Admin workflows

Updated 13 December 2026.

## School management

Schools ? Register school ? provisioning ? school workspace. The eye opens Overview; the pencil opens Information. Information edits persist school name and onboarding details. Administrators edits active school administrator names and email. Shared identities cannot be changed through one school. Branding, verified domains, modules, subscription terms, finance, suspension/reactivation and provisioning retries remain in the school workspace.

## Platform operators

Users supports creation, role changes and enable/disable. Super Admin has full access. Support has tickets and in-app school notifications. Billing has quotes, subscription invoices/receipts and financial reports. API access is denied by default for restricted roles unless explicitly granted. Operators cannot change their own role or disable themselves. Role changes revoke refresh sessions and old-role access tokens fail validation. School accounts cannot be converted into platform operators through these controls.

## Plans and receipts

Platform Settings supports catalog creation and editing: monthly, six-month and annual prices; student limits; trial days; active/inactive availability. Existing quotes and issued invoices retain their recorded amounts. Plan codes are immutable after creation. Concurrent updates require the current version. Subscription Plans supports school quotes. Payments ? subscription invoices supports issuing invoices and recording payments received; it does not initiate UPI payments.

## Support

Support ? open ticket ? Manage / reply ? set priority and assignee ? add reply ? resolve or reopen. Replies and state changes persist. Stale forms are rejected instead of overwriting replies. Assignment is restricted to active platform operators.

## Notifications

Notifications ? select active school ? compose ? send. Delivery goes to active school administrators' existing in-app inbox. Delivery history records success, recipient count or failure. Failed deliveries can be retried; interrupted pending deliveries become retryable after five minutes. Inbox deduplication uses the delivery ID. DELIVERED means persisted to the inbox, not read. Email/SMS delivery is not part of this workflow.

## Monitoring and audit

Dashboard service health reads the monitoring API instead of assuming availability. Unknown/unreachable states are shown explicitly. Management writes record the acting operator in the platform audit log.

## Deployment and verification

Apply platform migrations, regenerate database clients, rebuild API and web, then restart the API. Both new local migrations were applied during implementation.

- API suite covers role enforcement, school changes, stale updates, plan management, support replies and inbox delivery.
- `node apps/api/scripts/verify-super-admin.mjs` exercises the running local API with temporary local accounts and removes its fixtures. It refuses nonlocal API/database URLs.
- Live checks cover login/logout, school reads, plan creation/update, ticket reply/resolve, role denial/revocation and stale edit rejection.
- Browser checks: 20 scenarios passed in Chrome, including desktop/mobile dashboards, school edit/save, plan creation, support handling, page navigation and restricted-role routing. See `super-admin-browser-test-report.md` for coverage and limits. Full school provisioning/payment receipt and notification delivery browser scenarios remain pending. No real school notifications are sent by the verification scripts.

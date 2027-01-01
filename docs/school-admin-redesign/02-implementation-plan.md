# Local implementation plan

Branch `feature/school-admin-redesign`. Keep the platform navigation and tenant migrations independent. Verify record counts on each local school. Test write operations with synthetic records in isolated PostgreSQL.

1. Preserve existing shell, branding, profile and dynamic permissions. Share a validated school and user year selection.
2. Add year-aware classes, sections and rollover. Exercise locks, teacher assignment, subject changes and dependency conflicts.
3. Finish staff reassignment, replacement and leave after verifying historical dependencies.
4. Design promotion and transfer history before changing enrolment records.
5. Extend year boundaries to daily work and results.
6. Verify the existing fee ledger and transport eligibility separately before financial changes.
7. Complete resource and communication editing, reports and dashboard simplification.
8. Repeat role, tenant, accessibility, translation, display and browser regression checks across all applications.

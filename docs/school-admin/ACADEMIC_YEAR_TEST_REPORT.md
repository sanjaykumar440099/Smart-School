# Academic Year Management — Verification

## Automated checks

- `pnpm --filter @smart-school/school-lite build` — passed.
- `pnpm --filter @smart-school/school-lite exec ng test --watch=false` — passed: 26 test files, 33 tests.
- `apps/school-lite/src/app/features/school/academics/academic-years/academic-years.page.spec.ts` — standalone component and selector coverage added.

## Manual browser checklist

1. Sign in with a school administrator who has admissions access.
2. Confirm the sidebar contains **Academics** and expands to **Academic Years**.
3. Open `/school/academics/academic-years` and confirm current, total, and upcoming summary cards.
4. Search a year, filter by Current/Upcoming/Previous, toggle date sorting, and paginate when more than eight records exist.
5. Open **Add Academic Year**, verify required-field and date-order validation, then create a valid year.
6. Confirm the new record appears after the API refresh and the shell academic-year selector reflects it when it is current.
7. Switch the language to Hindi and verify the page labels, statuses, validation messages, and empty/error states are translated.
8. Resize to mobile width and verify the drawer becomes full width and its body scrolls independently.
9. Sign in without `school:students:manage` and confirm the create button is hidden while read-only listing remains available.

The status filter also includes **Not current** for a non-current year whose dates include today.

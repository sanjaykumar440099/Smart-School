# School Admin portal review

31 December 2026 · School-Lite

Reviewed Angular routes, templates, navigation registries, relevant school API handlers and the school Prisma schema. The School-Lite Angular suite passed 79 tests in 51 files. This is a source review with automated tests. A signed-in browser walkthrough and tenant-specific permissions were outside this verification. No production or school records were changed.

## First priority — fix setup and year selection

1. **Classes and sections.** Students → Academic setup shows class names and section counts. It offers creation only. The school API lists and creates classes and creates sections. It has no update or removal handlers. See students.page.html lines 675–716 and apps/api/src/students/students.controller.ts lines 66–89.
2. **Academic years.** There are two creation forms, one inside Students and one under Academics. Only the latter refreshes the dashboard year service. The shell keeps its own year list. The current flag can be set on creation, with no action to make an existing upcoming year current. Consolidate creation and show a separate, confirmed Make current action. Keep viewing a different year separate from changing the school default.
3. **Year context.** The shell changes selectedAcademicYearId. Attendance initializes from the current year, staff assignments default to the current year, the student directory starts with an empty year filter, and Fees has its own selector. A header choice can disagree with the record being edited. Use one shared viewing year on year-specific pages. Show it on every save confirmation and warn before discarding unsaved work. Hide the selector on school-wide settings.

### Recommended Classes & Sections page

Place it under Academics and link to it from Students. Use one searchable list with Class, Sections, Enrolled students and Actions. Show section names as clickable labels. Put Add class in the header and Add section on each class row. Use a short edit drawer for names and order. Keep identifiers stable when renaming. Classes are shared across years, so show how many years a change affects.

Only allow permanent removal of an unused section or an empty, unused class. SchoolClass has a cascading relationship to Section in database/school/prisma/schema.prisma lines 283–316. Check dependencies transactionally before deletion, including student history, teacher allocations, timetable, attendance, fees, exams, learning and communications. Offer archive for referenced records, preserving historical reports. Keep tenant and permission checks on the server and record the actor and change in the school audit log.

## Other findings by workflow

| Area | Current behavior or gap | Recommended next action |
| --- | --- | --- |
| Dashboard and navigation | The year control appears school-wide but has limited scope. Several page templates repeat sign-out alongside the profile menu. | Keep one profile menu and one page title. Make dashboard shortcuts open the same destinations as sidebar links. |
| Admissions and students | The register is reached through Students. Profile editing covers names, gender and birth date. No dedicated transfer or promotion workflow was found in the student controller. | Separate enquiries from enrolment. Add section transfer and annual promotion with dated history and a preview of fee changes. |
| Staff and subjects | Creation and subject assignment exist. The staff controller lacks general profile editing, deactivation and assignment removal. Login email editing is separate. | Add Edit, Reassign and Deactivate. Check timetable conflicts and linked access before deactivation. |
| Attendance | The student view includes class-teacher setup. Staff check-in policy and daily actions share the attendance workspace. | Keep daily review first. Move teacher assignment and policy into setup with a link back. |
| Timetable | Multiple destinations share editors for routines, class timetables and teacher schedules. | Group setup separately from daily viewing. Always label draft versus published. |
| Transport | Both registries list 22 child paths. transport.routes.ts implements vehicles, drivers, routes and students. Other paths redirect to vehicles if reached. Actual visibility depends on assigned menus. | Remove unsupported destinations from selectable menus or connect the intended pages. Test each permitted link against its final URL. |
| Fees | The five current fee pages omit refunds. Refund review remains in fees.page.html under fees/legacy. This route is missing from the exact-match sidebar permission map. | Verify which ledger owns each payment before exposing a protected refund workflow. Preserve approval history. |
| Exams and learning | Creation, marks and completion or publication exist. The school controllers lack general draft correction actions for schedules and learning tasks. | Allow editing drafts and use an audited correction process after publication. |
| Library and inventory | Copy status, returns, stock movements and purchasing exist. General catalogue corrections are missing from the respective controllers. | Provide book and item editing with separate stock adjustments. Preserve circulation and transaction history. |
| Communications and website | Notices, calendar events, website news and website enquiries have separate destinations. | Label audience and publication status clearly. Group website tools under Content, Design and Publish. |
| Settings, billing and analytics | Settings includes membership, guardian links, leave review and branding. Reports and billing have separate pages. | Put leave review with attendance and guardian links on student profiles. Reserve settings for configuration and access. |
| English and Hindi | Student setup uses hard-coded English strings alongside translated screens. | Use shared translation keys for setup, validation, confirmations and empty states. |

## Acceptance checks for the next implementation

- Test two schools, a manager and a read-only account. Confirm permissions on both the screen and the API.
- Create a class and two sections. Rename one, reject duplicate names, remove the unused section and block removal of the populated class.
- Confirm existing attendance, fees and timetables still resolve after changes. Verify archive history and audit entries.
- Create an upcoming year, switch the viewing year, then make it current separately. Check dashboard, roster, attendance, fees and staff assignments after a reload.
- Check each enabled menu and deep link in English and Hindi on desktop and mobile. Verify keyboard navigation and cancellation without data loss.

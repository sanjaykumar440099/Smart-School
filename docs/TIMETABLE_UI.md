# Timetable delivery report

Verified in the local Sahyadri Public School lab on 17 December 2026. The applications use Angular 22 and the existing Ionic Angular 9.0.15 installation. The school domain resolves the tenant. The timetable administrator signs into [School Admin](http://teacher-lab.localhost:4300/login) as schedule-admin@example.test. Rahul uses [Teacher mobile](http://teacher-lab.localhost:8100/login) as teacher@example.com. Credentials are local test secrets.

## Feature coverage

| Area | Delivered and verified |
|---|---|
| Database and authentication | The existing isolated tenant database, assignment mappings, calendar, roles, tokens and active staff checks are reused. No new migration for the UI. |
| Swagger | [Local Swagger](http://localhost:3000/api/docs) has 37 admin and 6 teacher timetable operations. The new catalog and atomic routine bundle are restricted to admin users with staff management access. The [HTTP results](TIMETABLE_TESTS.md) include an overlap failure with rollback. |
| Navigation | All nine admin destinations were opened in Chrome. Related routes reuse the same editors. The staff-management-only administrator lands on Daily Routine. |
| Routines and periods | Set working days, hours, dates and shift label. Add, reorder or remove periods and breaks. Generate consecutive times using a lesson length and the duration of each configured break. A day-specific set replaces the default day, including Saturdays. Duplicate locked routines to edit them. |
| Class timetable | Filter by year, class, section and version. Click a draft teaching cell to select an eligible subject and teacher, enter or reuse a room label and add remarks. Published versions are read-only. |
| Assignment | Check recurring availability, staffing, room use, existing cover and daily/weekly load. Suggest the lowest-load eligible staff, review, then save as a batch. Copy a day by corresponding period order. The server rechecks assignments. |
| Publishing | Validate required periods and collisions. Review totals and staff load, then confirm publish. Duplicate or archive versions. |
| Teacher views | Dashboard summary, today, weekly navigation and date picker use server schedules and the school time zone. Expand a lesson for student, attendance, homework and class links. Cancelled lessons are read-only. |
| Substitutions | Availability uses the selected date and actual time interval. The replacement must have a matching staff assignment. Create, update and cancel cover from the admin page. |
| Reports | Weekly grids, teacher workload, Excel-compatible XML, print and browser Save as PDF. [Sample print output](timetable-screens/report.pdf). |
| Languages | 151 timetable keys in each English and Hindi dictionary. Checked key parity, Hindi script and live switching on both apps. Names and school-entered text retain the stored language. |

## Browser evidence

[Admin navigation](timetable-screens/admin-start.png) · [Routine](timetable-screens/routine.png) · [Class 8-A](timetable-screens/class-week.png) · [Assignment editor](timetable-screens/assignment.png) · [Teacher week](timetable-screens/teacher-week.png) · [Substitution](timetable-screens/substitute.png) · [Admin Hindi](timetable-screens/admin-hi.png) · [Admin mobile](timetable-screens/admin-mobile.png)

[Dashboard](timetable-screens/dashboard.png) · [Today](timetable-screens/today.png) · [Weekly](timetable-screens/weekly.png) · [Substitute teacher](timetable-screens/cover.png) · [Teacher Hindi](timetable-screens/teacher-hi.png)

The browser test created a short lab routine, blocked an overlapping assignment and overlapping published version, verified draft isolation, exercised suggestion, copy and bulk assignment, downloaded a spreadsheet and published the replacement. Rahul opened a lesson and submitted attendance. Prisma verified 20 records for the correct teacher, date and section. A temporary eligible mapping linked Leena Kapoor to the test class. The replacement appeared for Leena and the cancelled lesson appeared for Rahul. The phone viewports were 390 and 360 pixels wide. The browser test used real HTTP calls and PostgreSQL.

The test temporarily archives the original Class 8-A version. Its cleanup restores that version and removes only the lab test records. Post-run checks found 21 versions including 20 published, 900 entries, 326 mappings, two substitutions and 12,200 student attendance records. Some screenshots show the temporary timetable.

## Repeat the checks

Use the seeded [timetable lab](TIMETABLE.md) with the API on port 3000 and the two dev servers on ports 4300 and 8100. Use a normal working day with Class 8-B attendance still pending. Do not run concurrent lab edits. The test requires the local secondary teacher manifest and Chrome. From the repository root in PowerShell run the following.

~~~powershell
$env:TEACHER_LAB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Teacher password' -AsSecureString)).Password
$env:TIMETABLE_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Timetable admin password' -AsSecureString)).Password
node apps/api/scripts/teacher-lab/verify-timetable.mjs --local-test
node apps/mobile/e2e/timetable.mjs --local-test
pnpm --dir apps/school-lite exec ng test --watch=false
pnpm --dir apps/mobile exec ng test --watch=false
pnpm --dir apps/school-lite exec ng build --configuration production
pnpm --dir apps/mobile exec ng build --configuration production
~~~

## Results and limits

School Admin passed 40 unit tests and mobile passed 22. Both production builds succeeded. The mobile initial bundle was 1.11 MB, 112.61 kB over the warning threshold. The budget was unchanged.

The shift label is part of the routine name. Workload limits are local inputs for assignment suggestions and review, not persistent school policy. Suggestions balance teacher load using the existing mappings and do not enforce a curriculum quota. Rooms use labels because there is no room inventory. Attendance and staff status provide absence information until an approved leave workflow exists. The system has no lesson-plan endpoint. PDF output uses the print dialog. Excel export uses SpreadsheetML XML. Native-device builds, production deployment and third-party spreadsheet rendering were outside the local browser verification.

# Sunrise Public School · Local timetable lab

Verified on 17 December 2026 in Asia/Kolkata. This is an isolated school database in the local Docker cluster. The application resolves the school from the browser hostname. The timetable administrator has the staff management permission and lands in Daily Routine.

- [School Admin](http://sunrise-public-school.localhost:4300/login) — admin@sunrise.example.test
- [Ionic teacher](http://sunrise-public-school.localhost:8100/login) — teacher@example.com
- [Swagger](http://localhost:3000/api/docs)
- [Audited counts and weekly schedules](SUNRISE_TIMETABLE.md)
- [API results](SUNRISE_API.md)

## Reproduce from the repository root in PowerShell

Start the local Docker database and use the built worker and generated database clients. Run the API on 3000 and the two Angular development servers on 4300 and 8100 for browser checks. The credentials are supplied at runtime. Keep these demo passwords out of Git.

```powershell
$env:TIMETABLE_ADMIN_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'Local timetable admin password' -AsSecureString)).Password
$env:TEACHER_LAB_PASSWORD = [Net.NetworkCredential]::new('', (Read-Host 'Local Rahul password' -AsSecureString)).Password
node apps/api/scripts/teacher-lab/seed-sunrise.mjs --local-test
node apps/api/scripts/teacher-lab/verify-sunrise.mjs --local-test
node apps/mobile/e2e/sunrise.mjs --local-test
node apps/api/scripts/teacher-lab/audit-sunrise.mjs --local-test
```

The seed checks the loopback Docker cluster and the school provisioning marker. The platform account and school writes run in separate transactions. Repeating the seed added zero rows. The first seed anchors calendar scenarios for the current April–March year. It does not move leave or substitution dates each time it runs. The roster is a single-year fixture. Use the browser attendance scenario on a working day when Rahul teaches 8-B. On leave or closure dates, inspect the corresponding dated timetable instead.

Rahul shares his existing platform identity with the Sahyadri test tenant. His existing password was verified and preserved. Cleanup of the older lab refuses to delete shared accounts. New faculty accounts use independent random passwords. No email, SMS or push job is created. The only fixture notifications are school inbox records.

## Verified workflows

| Workflow | Observed result |
|---|---|
| [Admin routine](sunrise-screens/periods.png), [8-A](sunrise-screens/published-8a.png), [teacher week](sunrise-screens/teacher-week.png), [workload](sunrise-screens/workload.png) | School Admin login and timetable screens passed in Chrome. |
| [Assignment](sunrise-screens/assignment.png), [publication](sunrise-screens/today.png), [substitution](sunrise-screens/substitute.png) | A temporary section and after-school period isolated the write test. The teacher could not see the draft. Publication made Room 801 visible and reassignment showed cancellation to the original teacher. The temporary schedule was removed. |
| [Dashboard](sunrise-screens/dashboard.png), [actual day](sunrise-screens/actual-day.png), [week](sunrise-screens/weekly.png) | Seven teaching periods on 17 December including one cover. The regular week has 34 lessons. One additional cover and six covered lessons on approved leave brought the effective week to 29 lessons, or 21 h 45 min. Current and next were empty after school. |
| Attendance | Opened Room 116 from the timetable and saved the roster. Verified 20 records marked by Rahul in Class 8-B and confirmed persistence on the second run. |
| [Hindi teacher](sunrise-screens/teacher-hi.png), [Hindi admin](sunrise-screens/admin-hi.png), [narrow admin](sunrise-screens/admin-mobile.png) | English and Hindi headings and narrow layouts passed in Chrome. Dynamic subject names reflect the stored English data. |
| API | Matched the OpenAPI operations for the timetable controllers. Verified conflicts, access boundaries, simultaneous writes, closures, exceptions, substitutions and workload calculations. |

The browser tests ran in desktop Chrome and a mobile viewport. They did not exercise a native Android installation. The school timetable schema stores rooms as text. SectionHomeroom assigns a unique room and a class teacher per section for the year. StaffLeaveRequest records approved leave, mirrored by EXCUSED staff attendance for the existing availability rules. Pending substitutions have no status in the current API. Saturday's Class 8-A activity is Music. The two half-days remove periods 6–8 in all 20 sections. The exam is a Saturday mathematics unit test after regular classes.

# School timetable and daily routines

## Audit and scope

The existing school database already contained AcademicYear, SchoolClass, Section, Subject, StaffMember, StaffSubjectAssignment, StaffAttendance, SchoolCalendarEvent and ExamSchedule. The earlier Swagger contract supported staff allocations, attendance, calendar and exams. Neither the school-admin app nor the teacher API provided weekly published schedules, working-hour configuration, substitute assignments or dated changes. This implementation adds backend services and Swagger operations. Angular and Ionic presentation work remains separate.

The original staff assignment identifies a teacher, subject, section and academic year. Each school has a separate database. The authenticated school selects the connection. The section supplies the class and the routine supplies the academic year. A timetable entry references the original assignment to prevent unrelated teacher and subject IDs.

## Relationships

~~~mermaid
erDiagram
  AcademicYear ||--o{ SchoolRoutine : defines
  SchoolRoutine ||--o{ SchoolPeriod : contains
  SchoolRoutine ||--o{ SchoolTimetable : governs
  SchoolClass ||--o{ Section : contains
  Section ||--o{ SchoolTimetable : versions
  SchoolTimetable ||--o{ SchoolTimetableEntry : schedules
  SchoolPeriod ||--o{ SchoolTimetableEntry : times
  StaffMember ||--o{ StaffSubjectAssignment : teaches
  Subject ||--o{ StaffSubjectAssignment : identifies
  AcademicYear ||--o{ StaffSubjectAssignment : scopes
  Section ||--o{ StaffSubjectAssignment : receives
  StaffSubjectAssignment ||--o{ SchoolTimetableEntry : assigns
  SchoolTimetableEntry ||--o{ SchoolTimetableSubstitution : covers
  StaffMember ||--o{ SchoolTimetableSubstitution : substitutes
  SchoolTimetableEntry ||--o{ SchoolTimetableException : changes
~~~

## Verified local database

The lab is Sahyadri Public School at teacher-lab.localhost. Its school database is ss_af8dab19da3848388cbb398a9af3dc6e. Migration 20261217060000_school_timetables was applied to this database only. It was the 22nd migration. The base lab provides a current academic year, 10 classes, 20 sections, 10 subjects and 400 students.

| Table | Records after tests | Purpose |
|---|---:|---|
| SchoolRoutine | 1 | Day school, Monday through Saturday |
| SchoolPeriod | 18 | 11 standard slots and 7 Saturday slots |
| SchoolTimetable | 21 | 20 published versions and 1 empty draft |
| SchoolTimetableEntry | 900 | 45 lessons per section |
| SchoolTimetableSubstitution | 2 | Dated training cover |
| SchoolTimetableException | 0 | Disposable cancellation and rescheduling verified and removed |
| StaffMember | 30 | 10 existing and 20 new teaching profiles |
| StaffSubjectAssignment | 326 | 60 existing and 266 new mappings |

The full day has eight lessons, assembly, a short break and lunch. Saturday has assembly, a short break and five lessons. Rahul teaches Mathematics and Science across 6-A, 7-A, 8-A, 8-B and 9-A. On 17 December 2026 his account returned 225 minutes today and 1,260 minutes across 28 lessons in the selected week. The extra staff are profiles only.

## Local setup and validation

Use the configured development Docker cluster and built project dependencies described in [Teacher lab](TEACHER_LAB.md). Keep the local API on port 3000. In PowerShell at the repository root run the following. For an existing populated lab use its original passwords. Secrets are process variables and stay outside the repository.

~~~powershell
pnpm db:generate:school
pnpm --filter @smart-school/database-clients build
$env:TEACHER_LAB_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Teacher lab password' -AsSecureString)).Password
$env:TIMETABLE_ADMIN_PASSWORD = [System.Net.NetworkCredential]::new('', (Read-Host 'Timetable admin password' -AsSecureString)).Password
node apps/api/scripts/teacher-lab/seed.mjs --local-test
node apps/api/scripts/teacher-lab/migrate-timetable.mjs --local-test
node apps/api/scripts/teacher-lab/seed-timetable.mjs --local-test
node apps/api/scripts/teacher-lab/verify-timetable.mjs --local-test
node apps/api/scripts/teacher-lab/verify.mjs --local-test
Remove-Item Env:TEACHER_LAB_PASSWORD, Env:TIMETABLE_ADMIN_PASSWORD
~~~

The migration helper checks the local cluster, school marker and tenant metadata, then invokes Prisma migrate deploy with prisma.school.config.ts and the verified tenant connection. Use the normal school migration rollout before enabling these endpoints on other tenants. The live tests require the baseline dataset and create disposable resources. Repeating the timetable seed inserted zero rows. Fixed seed IDs preserve existing assignments and substitution dates. The original lab cleanup refuses additional records, including these timetables. It is intentionally unsuitable for removing the expanded lab.

## API usage

See [Swagger](http://localhost:3000/api/docs) and the [complete endpoint list, HTTP results and sample JSON](TIMETABLE_TESTS.md). Send the tenant origin http://teacher-lab.localhost:8100 or an accepted tenant-host header to the local API. Authenticate with POST /api/v1/auth/school/login and use the returned accessToken as a Bearer token. The local admin is schedule-admin@example.test and the teacher is teacher@example.com. The admin has the SCHOOL_ADMIN role with only school:staff:manage. The teacher requires TEACHER and school:teacher:portal:read. Both need the staff module enabled.

1. Use /api/v1/school/schedule/routines to define a shift. Working days use ISO numbers 1–7. Use one IANA timezone across shifts. Times are local 24-hour HH:mm. A day-specific period set replaces the complete default set for that weekday.
2. Create periods before assigning the routine to a timetable. A referenced routine is locked, including when used by a draft. For changed hours use a new routine. Start a timetable for each section at /api/v1/school/schedule/timetables.
3. Add entries with periodId, dayOfWeek, assignmentId and optional room and remarks. Bulk assignment accepts an entries array. Publish only after all teaching slots are filled. Validation compares actual intervals across effective date ranges. Adjacent lessons can share an endpoint. Room labels are trimmed and compared case-insensitively.
4. Duplicate a version to prepare a draft. Archive the previous version before publishing an overlapping replacement. The original remains available to administrators. Teacher queries read published versions only.
5. Use teachers/available for a section, subject, date and time range. Substitution requires an active eligible teacher. Exceptions affect a single entry on its scheduled date. Use HALF_DAY on each omitted lesson. SPECIAL_CLASS, ACTIVITY and EXAM label an existing slot. RESCHEDULED changes its hours on that date. Change the recurrence or create a new version for additional weekly slots.
6. Teacher reads under /api/v1/school/teacher/timetable derive identity from the token. Use ?date=YYYY-MM-DD for a selected date or week, /today for the school date, /weekly for Monday through Sunday, /next-period for the next lesson that day, /workload for daily and weekly totals and /substitutions for that week.

## Test evidence and constraints

The verifier checks all 35 admin and 6 teacher operations against the live OpenAPI paths. Duplicate concurrent writes returned one 201 and one 409. The failed bulk insert rolled back. An independent SQL interval join found zero teacher, section or room collisions across all 900 entries. Teacher-to-admin and admin-to-teacher requests returned 403. A teacher token sent under a different school origin returned 401. The [earlier teacher regression suite](TEACHER_LAB_RESULTS.md) also passed.

Writes acquire a PostgreSQL transaction advisory lock inside the tenant database. Other code writing directly to these tables must use the same lock. Calendar holidays suppress lessons and overlapping exam schedules cancel normal lessons. No classroom inventory or approved teacher leave table exists. Availability and substitutions use active staff status and recorded absent or excused attendance. The API cannot predict future approved leave absent from these sources. The engine uses the local school clock and one timezone per school. The local integration tests do not establish production load capacity.

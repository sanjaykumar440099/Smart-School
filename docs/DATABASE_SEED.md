# Teacher demo database

Run from the repository root after local migrations and provisioning.

```powershell
node apps/api/scripts/seed-teacher-demo.mjs --local-demo
```

The script reuses the existing Maple Grove Demo School and its verified maple-grove-demo.localhost domain. It requires the local smart_school_platform database, the existing TEACHER role, matching SchoolDatabaseMetadata, and a local database admin connection from the root .env. Never run against production, tunnels or a shared database. It uses Prisma, deterministic IDs, conflict checks and duplicate skipping. It does not replace passwords or reset edited grades. Platform and school writes are separate transactions. Rerun after correcting a failed setup. An unrelated current academic year stops the seed.

## Local teacher accounts

Use maple.teacher1@example.test through maple.teacher5@example.test. The first account is used by Playwright. Retrieve its randomly generated development password locally in PowerShell.

```powershell
$file = Get-ChildItem -LiteralPath $HOME -Filter '.smart-school-teacher-demo-*.json' | Select-Object -First 1
(Get-Content -Raw -LiteralPath $file.FullName | ConvertFrom-Json)[0]
```

Keep this file private. It is outside Git. No credentials are embedded in the app or documentation. The test accounts already have personal passwords. If you change a password, update its local test entry or the seed will refuse to overwrite it.

| School records | Seed count |
|---|---:|
| AcademicYear | 1 |
| StaffMember, platform users and memberships | 5 each |
| SchoolClass / Section | 10 / 20 |
| Subject / StaffSubjectAssignment | 8 / 20 |
| Student / StudentEnrollment | 100 / 100 |
| StudentAttendance | 3,000 across 30 dates |
| LearningTask | 20 homework and 15 assignments |
| LearningMaterial | 20 |
| Examination / ExamSchedule / ExaminationMark | 5 / 20 / 100 |
| SchoolNotification / SchoolAnnouncement | 20 / 10 |
| SchoolCalendarEvent | 2 |

Playwright writes to this demo school. Publishing creates additional tasks and five submission rows per class. The seed intentionally leaves these in place. No teacher leave or weekly timetable tables exist. StudentLeaveRequest belongs to the parent workflow.


The verified local snapshot after testing had 24 homework records, 15 assignments, 20 submission rows and zero duplicate attendance keys. Counts grow with each publication in the browser suite.

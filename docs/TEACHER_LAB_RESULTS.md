# Local teacher validation · 2026-12-17

Sahyadri Public School · teacher-lab.localhost · synthetic data only. Counts exclude operational logs, sessions and migration history.

| Table Name | Records Created | Verification | Status |
|---|---:|---|---|
| School | 1 | Prisma count | Passed |
| SchoolDomain | 1 | Prisma count | Passed |
| SchoolBranding | 1 | Prisma count | Passed |
| SchoolModule | 8 | Prisma count | Passed |
| SchoolRole | 3 | Prisma count | Passed |
| RolePermission | 6 | Prisma count | Passed |
| ProvisioningJob | 1 | Prisma count | Passed |
| PlatformUser | 31 | Prisma count | Passed |
| SchoolMembership | 31 | Prisma count | Passed |
| SchoolDatabaseMetadata | 1 | Prisma count | Passed |
| AcademicYear | 1 | Prisma count | Passed |
| SchoolClass | 10 | Prisma count | Passed |
| Section | 20 | Prisma count | Passed |
| Subject | 10 | Prisma count | Passed |
| StaffMember | 30 | Prisma count | Passed |
| SchoolUserProfile | 10 | Prisma count | Passed |
| StaffSubjectAssignment | 326 | Prisma count | Passed |
| Student | 400 | Prisma count | Passed |
| Guardian | 400 | Prisma count | Passed |
| StudentGuardian | 400 | Prisma count | Passed |
| StudentEnrollment | 400 | Prisma count | Passed |
| PortalGuardianAccount | 20 | Prisma count | Passed |
| StudentLeaveRequest | 20 | Prisma count | Passed |
| StudentAttendance | 12200 | Prisma count | Passed |
| StaffAttendance | 310 | Prisma count | Passed |
| LearningTask | 50 | Prisma count | Passed |
| LearningSubmission | 800 | Prisma count | Passed |
| LearningMaterial | 60 | Prisma count | Passed |
| Examination | 5 | Prisma count | Passed |
| ExaminationGradeBand | 25 | Prisma count | Passed |
| ExamSchedule | 300 | Prisma count | Passed |
| ExaminationMark | 3000 | Prisma count | Passed |
| SchoolNotification | 20 | Prisma count | Passed |
| SchoolAnnouncement | 10 | Prisma count | Passed |
| SchoolCalendarEvent | 6 | Prisma count | Passed |

Both databases have validated foreign keys. Each of the 20 sections has 20 enrolments. The 50 tasks comprise 30 homework items and 20 assignments.

| API Endpoint | Method | HTTP Status | Test Result |
|---|---|---:|---|
| /api/v1/auth/school/login | POST | 200 | Passed |
| /api/v1/auth/school/session | POST | 200 | Passed |
| /api/v1/auth/school/refresh | POST | 200 | Passed |
| /api/v1/school/teacher/overview | GET | 200 | Passed |
| /api/v1/school/teacher/attendance/roster | GET | 200 | Passed |
| /api/v1/school/teacher/homework | GET | 200 | Passed |
| /api/v1/school/teacher/exams | GET | 200 | Passed |
| /api/v1/school/teacher/bulletin | GET | 200 | Passed |
| /api/v1/school/teacher/materials | GET | 200 | Passed |
| /api/v1/school/teacher/overview | GET | 401 | Denied as expected |
| /api/v1/school/teacher/attendance/roster | GET | 404 | Denied as expected |
| /api/v1/auth/school/logout | POST | 200 | Passed |
| /api/v1/school/teacher/attendance | POST | 201 | Passed |
| /api/v1/school/teacher/homework | POST | 201 | Passed |
| /api/v1/school/teacher/homework/{taskId} | PUT | 200 | Passed |
| /api/v1/school/teacher/homework/{taskId} | DELETE | 200 | Passed |
| /api/v1/school/teacher/homework/{taskId}/publish | POST | 201 | Passed |
| /api/v1/school/teacher/homework/{taskId}/submissions | GET | 200 | Passed |
| /api/v1/school/teacher/homework/{taskId}/submissions | PUT | 200 | Passed |
| /api/v1/school/teacher/exams/{scheduleId}/marks | GET | 200 | Passed |
| /api/v1/school/teacher/exams/{scheduleId}/marks | POST | 201 | Passed |
| /api/v1/school/teacher/profile | PUT | 200 | Passed |
| /api/v1/auth/school/change-password | POST | 400 | Denied as expected |
| /api/v1/auth/school/change-password | POST | 200 | Passed |
| /api/v1/auth/school/refresh | POST | 401 | Denied as expected |

The 401 overview tests cover missing authentication and a mismatched tenant. The 404 roster test covers an unassigned section. Password validation rejected seven characters and rotation invalidated the previous refresh token.

Rahul Sharma has 5 sections, 2 subjects, 10 allocations, 100 students, 20 tasks, 30 visible exam schedules, 10 materials and 5 unread notifications. Completed registers today: 4 of 5.

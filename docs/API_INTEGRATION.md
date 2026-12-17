# Teacher API integration checklist

The running NestJS OpenAPI document is at http://localhost:3000/api/docs/openapi.json and its interactive UI at http://localhost:3000/api/docs. The initial document had 182 paths. The updated document has 187 paths and 16 teacher operations. All paths below start with /api/v1. Hostnames resolve through the verified browser origin or the native X-Tenant-Host header. Access requires an active school membership and role. Teacher routes also check the module, permission, active teaching staff email and applicable class or subject assignment.

| Integrated | Method and path | Screen and data |
|---|---|---|
| Yes | GET public/tenant-config | School name, theme and assets |
| Yes | POST auth/school/login, session, refresh, logout | Email, password, optional first-use newPassword, bearer session, rotating refresh token |
| Yes, new | POST auth/school/change-password | Current and new passwords, revoke refresh sessions |
| Yes | GET school/teacher/overview | Teacher, academic year and assignments |
| Yes, new | PUT school/teacher/profile | Own displayName only |
| Yes | GET school/teacher/attendance/roster | academicYearId, sectionId, date. Student list, details, attendance history |
| Yes | POST school/teacher/attendance | Same scope, records with studentId, status and note. Maximum 250 |
| Yes | GET and POST school/teacher/homework | Tasks, create with class/year/subject IDs, type, title, instructions, dueDate and optional maximumScore, titleHi and instructionsHi |
| Yes, new | PUT and DELETE school/teacher/homework/{taskId} | Author-only draft, unchanged scope and no submissions |
| Yes | POST school/teacher/homework/{taskId}/publish | Publish draft and initialize submissions |
| Yes | GET and PUT school/teacher/homework/{taskId}/submissions | Roster, status, score and feedback |
| Yes | GET school/teacher/exams | Assigned unfinished schedules |
| Yes | GET and POST school/teacher/exams/{scheduleId}/marks | Roster, marks, status and note |
| Yes, new | GET school/teacher/bulletin | Personal notifications, published announcements and scheduled events, latest 100 per category |
| Yes, new | GET school/teacher/materials | Assigned non-archived resources |

The original teacher endpoints return arrays in server order without page cursors. Search, class/type filters and show-more controls run locally. The roster authorizes by assignment. No admin endpoints are used. No separate weekly timetable, employee leave, full performance transcript, notification-read mutation or curriculum administration contract was found. Editing and deleting published schoolwork would need an explicit policy for existing submissions.


# School Admin Dashboard API Mapping

Authenticated endpoints use the existing School Lite API client and school access token. The backend derives school scope from the session and tenant host; the dashboard does not send a caller-selected school ID.

| Data | Existing endpoint | Module / permission | Use and limits |
|---|---|---|---|
| Tenant name/status, enabled modules, role and permissions | `GET /api/v1/school/dashboard` | `dashboard` + `school:dashboard:read` | Shared/cached between shell and dashboard. |
| Student total and academic years | `GET /api/v1/school/students/summary`; `GET /api/v1/school/academic-years` | `admissions` + `school:students:read` | Provides active count and year options. |
| New admissions and section strength | `GET /api/v1/school/analytics?from=...&to=...&timezone=...` | `analytics` + `school:analytics:read` | Current-month admissions and by-section totals. |
| Current-month fee collection | Same date-filtered analytics endpoint | `analytics` + `school:analytics:read` | Uses the API's `fees.collected` for the requested period. |
| Staff count | `GET /api/v1/school/staff/summary` | `staff` + `school:staff:read` | Active teachers plus other staff. |
| Today's attendance | `GET /api/v1/school/attendance/reports?kind=STUDENT&from=YYYY-MM-DD&to=YYYY-MM-DD` | `attendance` + `school:attendance:read` | Present/late, absent and excused records. Unmarked is only calculated if student total is known. |
| Seven-day attendance trend | Same attendance report with a seven-day range | `attendance` + `school:attendance:read` | Plots returned days only; missing days are not treated as zero. |
| Academic-year fee totals | `GET /api/v1/school/fees?academicYearId=...` | `fees` + `school:fees:read` | Collected/outstanding invoice totals and year options. The initial request uses the backend's current year. |
| Upcoming examinations | `GET /api/v1/school/examinations` | `examinations` + `school:exams:read` | Filters to examinations that have not ended. |
| Upcoming homework deadlines | `GET /api/v1/school/learning` | `learning` + `school:learning:read` | Filters published tasks whose due date has not passed; Hindi task titles use translations. |
| Pending parent leave requests | `GET /api/v1/school/portal/admin/leave-requests` | `portal` + `school:portal:manage` | Shows the pending count and first four requests ordered by start date. |
| Active vehicle count | `GET /api/v1/school/transport/admin` | `transport` + `school:transport:manage` | Counts active vehicles; the current endpoint requires manage permission. |
| School subscription terms | `GET /api/v1/school/billing` | `school:billing:read` | Billing is read-only for school admins; no payment action is presented. |
| Notifications/unread count | `GET /api/v1/school/communications/notifications` | `communications` + `school:communications:read` | Recent notifications, not an audit feed. Shared/cached between header and dashboard. |
| Upcoming events | `GET /api/v1/school/communications/admin` | `communications` + `school:communications:manage` | Existing calendar records and translations; read permission alone cannot access this route. |
| Signed-in user's name | `GET /api/v1/school/members` | `school:members:read` | Shell matches the dashboard response's `userId`; otherwise initials and role label are used. |
| Public tenant branding | `GET /api/v1/public/tenant-config` | Public, tenant resolved from host | App initializer loads branding before rendering. Relative asset URLs use `environment.apiUrl` origin. |

## Backend data gaps

Current APIs do not provide monthly fee history buckets, a school activity/audit feed authorized for this dashboard, marks/admission alerts, vehicle-document expiry, live GPS status, student gender breakdown, or class capacity. No corresponding chart or metric is fabricated. The fee endpoint provides academic-year totals; analytics provides the selected date range, not historical monthly buckets. AI insights remain on-demand and are not called automatically.

Student analytics are school-wide. The class bars therefore link to the existing student directory without claiming a class-specific filter.

The generated OpenAPI document is `docs/api/openapi.json`; `docs/swagger.json` is not present. The mappings were verified against the controllers and generated document.

# Academic Year API Mapping

| UI operation | HTTP request | Permission/module | Backend behavior |
| --- | --- | --- | --- |
| Load list | `GET /api/v1/school/academic-years` | `school:students:read` / `admissions` | Returns a direct array ordered by current year first, then start date descending. |
| Create | `POST /api/v1/school/academic-years` | `school:students:manage` / `admissions` | Accepts `name`, `startDate`, `endDate`, and `isCurrent`; validates the date range and name uniqueness. |

## DTO used by the page

```json
{
  "name": "2026 – 2027",
  "startDate": "2026-04-01",
  "endDate": "2027-03-31",
  "isCurrent": true
}
```

The backend controller and DTO are the source of truth:

- `apps/api/src/students/students.controller.ts`
- `apps/api/src/students/dto/create-academic-year.dto.ts`
- `apps/api/src/students/students.service.ts`

The create response is followed by a fresh GET so the page, shell selector, and dashboard share the authoritative list. `ACADEMIC_YEAR_CONFLICT` is displayed as a friendly translated error.

## Verified response shape

The controller returns the Prisma records directly (there is no `data` wrapper):

```json
[
  {
    "id": "cuid",
    "name": "2026 – 2027",
    "startDate": "2026-04-01T00:00:00.000Z",
    "endDate": "2027-03-31T00:00:00.000Z",
    "isCurrent": true
  }
]
```

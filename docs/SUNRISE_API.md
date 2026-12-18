# Timetable API verification · 2026-12-17

| API endpoint | Method | HTTP status | Result |
|---|---|---|---|
| /api/v1/public/tenant-config | GET | 200 | Passed |
| /api/v1/auth/school/login | POST | 200 | Passed |
| /api/v1/school/schedule/routines | GET | 403 | Denied as expected |
| /api/v1/school/teacher/timetable | GET | 403 | Denied as expected |
| /api/v1/school/teacher/timetable | GET | 401 | Denied as expected |
| /api/v1/school/schedule/routines | GET | 200 | Passed |
| /api/v1/school/schedule/timetables | GET | 200 | Passed |
| /api/v1/school/schedule/routines | POST | 400 | Denied as expected |
| /api/v1/school/schedule/routines | POST | 201 | Passed |
| /api/v1/school/schedule/routines/{id} | GET | 200 | Passed |
| /api/v1/school/schedule/routines/{id} | PUT | 200 | Passed |
| /api/v1/school/schedule/routines/{id}/periods | POST | 201 | Passed |
| /api/v1/school/schedule/routines/{id}/periods | POST | 409 | Denied as expected |
| /api/v1/school/schedule/periods/{id} | DELETE | 200 | Passed |
| /api/v1/school/schedule/routines/{id}/periods | GET | 200 | Passed |
| /api/v1/school/schedule/timetables | POST | 201 | Passed |
| /api/v1/school/schedule/timetables/{id} | GET | 200 | Passed |
| /api/v1/school/schedule/timetables/{id} | PUT | 200 | Passed |
| /api/v1/school/schedule/timetables/{id}/entries | POST | 409 | Denied as expected |
| /api/v1/school/schedule/timetables/{id}/entries | POST | 400 | Denied as expected |
| /api/v1/school/schedule/timetables/{id} | DELETE | 200 | Passed |
| /api/v1/school/schedule/periods/{id} | PUT | 200 | Passed |
| /api/v1/school/schedule/entries/{id} | DELETE | 200 | Passed |
| /api/v1/school/schedule/timetables/{id}/entries | POST | 201 | Passed |
| /api/v1/school/schedule/entries/{id} | PUT | 200 | Passed |
| /api/v1/school/schedule/timetables/{id}/bulk-assign | POST | 409 | Denied as expected |
| /api/v1/school/schedule/timetables/{id}/entries | GET | 200 | Passed |
| /api/v1/school/schedule/timetables/{id}/bulk-assign | POST | 201 | Passed |
| /api/v1/school/schedule/timetables/{id}/validate | POST | 201 | Passed |
| /api/v1/school/schedule/timetables/{id}/publish | POST | 201 | Passed |
| /api/v1/school/schedule/timetables/{id} | PUT | 409 | Denied as expected |
| /api/v1/school/schedule/routines/{id} | PUT | 409 | Denied as expected |
| /api/v1/school/schedule/timetables/{id}/duplicate | POST | 201 | Passed |
| /api/v1/school/schedule/timetables/{id}/publish | POST | 409 | Denied as expected |
| /api/v1/school/schedule/teachers/available | GET | 200 | Passed |
| /api/v1/school/schedule/substitutions | POST | 201 | Passed |
| /api/v1/school/schedule/substitutions/{id} | PUT | 200 | Passed |
| /api/v1/school/schedule/substitutions | GET | 200 | Passed |
| /api/v1/school/teacher/timetable | GET | 200 | Passed |
| /api/v1/school/schedule/substitutions/{id} | DELETE | 200 | Passed |
| /api/v1/school/schedule/exceptions | POST | 201 | Passed |
| /api/v1/school/schedule/exceptions | GET | 200 | Passed |
| /api/v1/school/schedule/exceptions/{id} | PUT | 200 | Passed |
| /api/v1/school/schedule/exceptions/{id} | DELETE | 200 | Passed |
| /api/v1/school/schedule/timetables/{id}/archive | POST | 201 | Passed |
| /api/v1/school/schedule/substitutions | POST | 409 | Denied as expected |
| /api/v1/school/schedule/classes/{classId}/sections/{id}/timetable | GET | 200 | Passed |
| /api/v1/school/schedule/teachers/{id}/timetable | GET | 200 | Passed |
| /api/v1/school/schedule/teachers/{id}/workload | GET | 200 | Passed |
| /api/v1/school/teacher/timetable/today | GET | 200 | Passed |
| /api/v1/school/teacher/timetable/weekly | GET | 200 | Passed |
| /api/v1/school/teacher/timetable/workload | GET | 200 | Passed |
| /api/v1/school/teacher/timetable/next-period | GET | 200 | Passed |
| /api/v1/school/teacher/timetable/substitutions | GET | 200 | Passed |
| /api/v1/school/schedule/catalog | GET | 200 | Passed |
| /api/v1/school/schedule/routine-bundle | POST | 201 | Passed |
| /api/v1/school/schedule/routine-bundle | POST | 409 | Denied as expected |
| /api/v1/school/schedule/routines/{id} | DELETE | 200 | Passed |

Concurrent identical assignments returned 201 and 409. A conflicting substitute, teacher, room, period and published version each returned 409. Holiday teaching minutes were zero. Temporary records were scoped to the local lab.

## Teacher schedule response excerpts

~~~json
{
  "date": "2026-12-17",
  "minutes": 315,
  "period": {
    "entryId": "afffa8ef-61e1-474e-8a44-1aee22caa947",
    "academicYearId": "1eefbf5c-3031-4ca0-86df-1eaebe068144",
    "subjectId": "db5413d4-4246-47ba-8a56-d9a8efa5c4a6",
    "periodId": "af0221a0-b02c-4f8a-8a48-ccbb152318f1",
    "name": "Period 1",
    "type": "TEACHING",
    "room": "Room 115",
    "remarks": null,
    "startTime": "08:15",
    "endTime": "09:00",
    "className": "Class 8",
    "section": "A",
    "sectionId": "d15e05bd-f5b0-42ad-8fb9-5f41da34d4fc",
    "subject": "Mathematics",
    "teacherId": "9c49084b-2afe-4a2e-82a6-5df89f073b58",
    "teacher": "Rahul Sharma",
    "substitution": false,
    "status": "COMPLETED"
  },
  "workload": {
    "daily": [
      {
        "date": "2026-12-14",
        "teachingPeriods": 6,
        "teachingMinutes": 270
      },
      {
        "date": "2026-12-15",
        "teachingPeriods": 6,
        "teachingMinutes": 270
      },
      {
        "date": "2026-12-16",
        "teachingPeriods": 6,
        "teachingMinutes": 270
      },
      {
        "date": "2026-12-17",
        "teachingPeriods": 7,
        "teachingMinutes": 315
      },
      {
        "date": "2026-12-18",
        "teachingPeriods": 0,
        "teachingMinutes": 0
      },
      {
        "date": "2026-12-19",
        "teachingPeriods": 4,
        "teachingMinutes": 180
      },
      {
        "date": "2026-12-20",
        "teachingPeriods": 0,
        "teachingMinutes": 0
      }
    ],
    "weeklyMinutes": 1305,
    "weeklyPeriods": 29
  }
}
~~~

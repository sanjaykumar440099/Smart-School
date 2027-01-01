# School API changes

All paths below use /api/v1/school and the existing authenticated school context.

- POST academic-years accepts an optional rollover source. PUT academic-years/:year edits a year. PUT academic-years/:year/status/:action closes, archives or restores.
- GET and POST academic-years/:year/classes list and add classes. PUT and DELETE target /:id beneath that collection.
- POST academic-years/:year/classes/:id/sections adds a section. PUT and DELETE append /:section.
- GET subjects/catalog?year=… returns subjects and that year's assignments. PUT and DELETE subjects/:id change or remove a subject. PUT subjects/:id/status/:action archives or restores it.
- PUT staff/:staffId requires expectedUpdatedAt. DELETE staff/:staffId/subjects/:assignment checks dependencies.
- The class teacher drawer reuses attendance/students/roster and attendance/students/owner.

Handle conflicts by refreshing stale records, retaining linked records or selecting an open year. No public endpoints added.

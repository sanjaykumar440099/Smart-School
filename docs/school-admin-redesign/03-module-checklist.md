# Implementation tracker

| Module | Existing problem | Changes made | API | DB | Test | Status |
|---|---|---|---|---|---|---|
| Navigation | Missing management destinations | Two routes and bilingual menu entries | Registry | Platform | Local menu inspection | Added |
| Year context | Several selectors | Shared header, scoped session choice, stale response guard | Existing | None | Angular | Partial coverage |
| Academic years | Creation only | Edit, close, archive, restore, structure copy | Years | School | Isolated service | Partial |
| Classes and sections | No management page | Search, counters, edit, capacity, teacher drawer, archive, restore, restricted delete | Catalog | School | Browser, unit, PostgreSQL | Teacher drawer verified with isolated services |
| Subjects | Limited management | Dedicated page, edits and guarded removal | Staff | School | Unit and PostgreSQL | Partial |
| Staff | No profile edit | Edit with stale write check | Staff | Existing | PostgreSQL | Replacement and leave pending |
| Students | Setup mixed with directory | Direct setup link and section filter | Enrolment checks | Existing | Build | Lifecycle pending |
| Attendance | Repeated selection | Active sections and owner validation | Attendance | Existing | Suite | Manual review pending |
| Exams and learning | Year mismatch | Year filtering | Exams, learning | Existing | Suite | Full editing pending |
| Timetable, fees and transport | Default year drift | Prefer shared selection in selected workflows | Existing | None | Build | Full regression pending |
| Dashboard | Duplicate year selector | Use header | Existing | None | Suite | Layout pending |
| Resources, communications, reports and website | See audit | No functional changes | None | None | Audit | Pending |

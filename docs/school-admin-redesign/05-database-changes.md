# Database changes

Two migration names each have separate platform and school SQL files under database/*/prisma/migrations.

- 20261231121000_academic_configuration adds YearClass and YearSection settings, yearSpecific flags, year closure and archive dates, a unique current-year constraint, restricted class deletion and a Classes & Sections navigation entry.
- 20261231125000_academic_subjects adds Subject.archivedAt and the Subjects navigation entry.

Legacy masters remain shared until a year-specific override exists. Archive shared masters for a particular year. Physical deletion is blocked for legacy masters and constrained by foreign keys for new ones. Rollover copies structure and capacities without copying student records. A school may have zero current years.

Both comparisons matched before and after for the local platform and 14 active school databases. Platform counts were 14 schools and 360 users. School totals were 1,316 students, 1,316 enrolments, 133 staff, 53 classes, 96 sections, 5 years, 173 fee invoices and 20,230 attendance entries. These are row counts for selected tables, not field-level checksums. The template database was outside this run.

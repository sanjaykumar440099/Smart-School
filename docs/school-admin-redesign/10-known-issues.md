# Remaining work and limitations

- Year changes reload some older pages. Validate remaining report, timetable, result and billing filters and labels. Some consumers still display the global class name.
- Rollover copies academic structure only. A fully guided review, historical assignment versions and promotion or transfer history are pending. The existing unique student and year enrolment constraint needs a separate placement history design for transfers.
- Master names remain globally unique within the school. Copy an existing structure when opening a new session. The subject catalog is school-wide. Assignments are year-specific.
- Verify teacher replacement, leave, resource edits, communications, exam and homework editing, payment and transport flows before release. Full role and tenant HTTP regression, dashboard redesign, and a full localization audit remain open.
- Green Valley's local year was present without a current flag. The selector can fall back to a listed year. Choosing a year in the header does not designate it as current for the school.
- A PostgreSQL client concurrent-query deprecation warning appeared during the isolated browser run. The operation succeeded. Review before upgrading pg. The tenant template database was not migrated.

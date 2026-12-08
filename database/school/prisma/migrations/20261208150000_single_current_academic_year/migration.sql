-- Keep the current academic year unambiguous in each tenant database.
CREATE UNIQUE INDEX "AcademicYear_single_current_key"
    ON "AcademicYear" ("isCurrent")
    WHERE "isCurrent" = true;

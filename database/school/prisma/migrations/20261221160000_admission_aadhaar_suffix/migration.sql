ALTER TABLE "Student" ADD COLUMN "aadhaarLastFour" VARCHAR(4),
  ADD CONSTRAINT "Student_aadhaar_suffix_check" CHECK (
    "aadhaarLastFour" IS NULL OR ("aadhaarAvailable" IS TRUE AND "aadhaarLastFour" ~ '^[0-9]{4}$')
  );

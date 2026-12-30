CREATE TABLE "TeacherCheckInPolicy" (
  "id" INTEGER PRIMARY KEY DEFAULT 1 CHECK ("id" = 1),
  "startTime" VARCHAR(5) NOT NULL CHECK ("startTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  "minutes" INTEGER NOT NULL CHECK ("minutes" BETWEEN 1 AND 240),
  "enabled" BOOLEAN NOT NULL
);
CREATE TABLE "TeacherCheckInExtension" (
  "staffMemberId" UUID NOT NULL REFERENCES "StaffMember"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "day" DATE NOT NULL,
  "until" TIMESTAMPTZ(6) NOT NULL,
  PRIMARY KEY ("staffMemberId", "day")
);
CREATE INDEX "TeacherCheckInExtension_day_idx" ON "TeacherCheckInExtension"("day");

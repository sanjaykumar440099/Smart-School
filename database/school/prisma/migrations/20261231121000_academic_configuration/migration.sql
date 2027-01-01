ALTER TABLE "AcademicYear" ADD COLUMN "archivedAt" timestamptz, ADD COLUMN "closedAt" timestamptz;
CREATE UNIQUE INDEX "one_current_school_year" ON "AcademicYear" ("isCurrent") WHERE "isCurrent";
CREATE TABLE "YearClass" (
  "yearId" uuid NOT NULL REFERENCES "AcademicYear"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "masterId" uuid NOT NULL REFERENCES "SchoolClass"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  name varchar(80) NOT NULL CHECK (length(trim(name)) > 0),
  "sortOrder" integer NOT NULL,
  "archivedAt" timestamptz,
  PRIMARY KEY ("yearId","masterId")
);
CREATE INDEX "YearClass_masterId_idx" ON "YearClass" ("masterId");
CREATE TABLE "YearSection" (
  "yearId" uuid NOT NULL REFERENCES "AcademicYear"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  "masterId" uuid NOT NULL REFERENCES "Section"(id) ON DELETE RESTRICT ON UPDATE CASCADE,
  name varchar(40) NOT NULL CHECK (length(trim(name)) > 0),
  capacity integer CHECK (capacity > 0),
  "archivedAt" timestamptz,
  PRIMARY KEY ("yearId","masterId")
);
CREATE INDEX "YearSection_masterId_idx" ON "YearSection" ("masterId");
ALTER TABLE "Section" DROP CONSTRAINT "Section_schoolClassId_fkey", ADD CONSTRAINT "Section_schoolClassId_fkey" FOREIGN KEY ("schoolClassId") REFERENCES "SchoolClass"(id) ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "SchoolClass" ADD COLUMN "yearSpecific" boolean NOT NULL DEFAULT false;
ALTER TABLE "Section" ADD COLUMN "yearSpecific" boolean NOT NULL DEFAULT false;

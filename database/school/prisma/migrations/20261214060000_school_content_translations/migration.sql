CREATE TABLE "SchoolAnnouncementTranslation" (
  "recordId" UUID NOT NULL REFERENCES "SchoolAnnouncement"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "language" VARCHAR(8) NOT NULL,
  "title" VARCHAR(160),
  "body" TEXT,
  PRIMARY KEY ("recordId", "language")
);

CREATE TABLE "SchoolCalendarEventTranslation" (
  "recordId" UUID NOT NULL REFERENCES "SchoolCalendarEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "language" VARCHAR(8) NOT NULL,
  "title" VARCHAR(160),
  "description" TEXT,
  PRIMARY KEY ("recordId", "language")
);

CREATE TABLE "LearningTaskTranslation" (
  "recordId" UUID NOT NULL REFERENCES "LearningTask"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "language" VARCHAR(8) NOT NULL,
  "title" VARCHAR(160),
  "instructions" TEXT,
  PRIMARY KEY ("recordId", "language")
);

CREATE TABLE "LearningMaterialTranslation" (
  "recordId" UUID NOT NULL REFERENCES "LearningMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "language" VARCHAR(8) NOT NULL,
  "title" VARCHAR(160),
  "description" TEXT,
  PRIMARY KEY ("recordId", "language")
);

ALTER TABLE "SchoolNotification" ADD COLUMN "titleHi" VARCHAR(160), ADD COLUMN "bodyHi" VARCHAR(500);

CREATE TABLE "StudentDocument" (
  "id" UUID PRIMARY KEY,
  "studentId" UUID NOT NULL REFERENCES "Student"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "filename" VARCHAR(180) NOT NULL,
  "mimeType" VARCHAR(32) NOT NULL,
  "digest" CHAR(64) NOT NULL,
  "size" INTEGER NOT NULL CHECK ("size" BETWEEN 1 AND 3145728),
  "data" BYTEA NOT NULL,
  "uploadedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "StudentDocument_studentId_digest_key" ON "StudentDocument"("studentId", "digest");
CREATE INDEX "StudentDocument_studentId_uploadedAt_idx" ON "StudentDocument"("studentId", "uploadedAt");

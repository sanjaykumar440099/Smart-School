CREATE TABLE "ParentSubscriptionTerm" (
  "membershipId" uuid PRIMARY KEY REFERENCES "SchoolMembership"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "endsAt" timestamptz(6) NOT NULL, "updatedAt" timestamptz(6) NOT NULL
);
CREATE TABLE "BusGpsDevice" (
  id uuid PRIMARY KEY, "schoolId" uuid NOT NULL REFERENCES "School"(id) ON DELETE CASCADE ON UPDATE CASCADE,
  "vehicleId" uuid NOT NULL, "tokenHash" char(64) NOT NULL, "lastFixAt" timestamptz(6)
);
CREATE UNIQUE INDEX "BusGpsDevice_schoolId_vehicleId_key" ON "BusGpsDevice"("schoolId","vehicleId");
CREATE UNIQUE INDEX "BusGpsDevice_tokenHash_key" ON "BusGpsDevice"("tokenHash");
CREATE TABLE "PlatformSupportTicket" (
  id uuid PRIMARY KEY, subject varchar(160) NOT NULL, description varchar(2000) NOT NULL,
  "createdAt" timestamptz(6) NOT NULL DEFAULT CURRENT_TIMESTAMP, "closedAt" timestamptz(6)
);

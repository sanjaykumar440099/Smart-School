-- CreateTable
CREATE TABLE "SchoolDatabaseMetadata" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "provisioningJobId" UUID NOT NULL,
    "schemaVersion" VARCHAR(40) NOT NULL,
    "initializedAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "SchoolDatabaseMetadata_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolUserProfile" (
    "id" UUID NOT NULL,
    "platformUserId" UUID NOT NULL,
    "displayName" VARCHAR(160) NOT NULL,
    "preferredLanguage" VARCHAR(10) NOT NULL DEFAULT 'en',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "SchoolUserProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SchoolAuditLog" (
    "id" UUID NOT NULL,
    "actorUserId" UUID,
    "action" VARCHAR(120) NOT NULL,
    "entityType" VARCHAR(120) NOT NULL,
    "entityId" VARCHAR(120),
    "requestId" VARCHAR(80),
    "metadata" JSONB,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SchoolAuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SchoolDatabaseMetadata_schoolId_key" ON "SchoolDatabaseMetadata"("schoolId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolDatabaseMetadata_provisioningJobId_key" ON "SchoolDatabaseMetadata"("provisioningJobId");

-- CreateIndex
CREATE UNIQUE INDEX "SchoolUserProfile_platformUserId_key" ON "SchoolUserProfile"("platformUserId");

-- CreateIndex
CREATE INDEX "SchoolAuditLog_actorUserId_createdAt_idx" ON "SchoolAuditLog"("actorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "SchoolAuditLog_entityType_entityId_idx" ON "SchoolAuditLog"("entityType", "entityId");

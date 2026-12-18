-- CreateEnum
CREATE TYPE "WebsiteLeadStatus" AS ENUM ('NEW', 'CONTACTED', 'FOLLOW_UP', 'CONVERTED', 'CLOSED');

-- CreateTable
CREATE TABLE "Website" (
    "schoolId" UUID NOT NULL,
    "assignedTemplate" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "draft" JSONB NOT NULL,
    "live" JSONB,
    "liveTemplate" TEXT,
    "publishedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "pending" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "Website_pkey" PRIMARY KEY ("schoolId")
);

-- CreateTable
CREATE TABLE "WebsiteAssignment" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "template" TEXT NOT NULL,
    "actor" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebsiteAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebsiteVersion" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "template" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "content" JSONB NOT NULL,
    "actor" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebsiteVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebsiteAsset" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "mime" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebsiteAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebsiteEnquiry" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "remarks" TEXT NOT NULL DEFAULT '',
    "followUp" DATE,
    "status" "WebsiteLeadStatus" NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebsiteEnquiry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WebsiteAssignment_schoolId_createdAt_idx" ON "WebsiteAssignment"("schoolId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "WebsiteVersion_schoolId_revision_key" ON "WebsiteVersion"("schoolId", "revision");

-- CreateIndex
CREATE INDEX "WebsiteAsset_schoolId_id_idx" ON "WebsiteAsset"("schoolId", "id");

-- CreateIndex
CREATE INDEX "WebsiteEnquiry_schoolId_kind_status_createdAt_idx" ON "WebsiteEnquiry"("schoolId", "kind", "status", "createdAt");

-- AddForeignKey
ALTER TABLE "Website" ADD CONSTRAINT "Website_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "School"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebsiteAssignment" ADD CONSTRAINT "WebsiteAssignment_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "Website"("schoolId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebsiteVersion" ADD CONSTRAINT "WebsiteVersion_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "Website"("schoolId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebsiteAsset" ADD CONSTRAINT "WebsiteAsset_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "Website"("schoolId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebsiteEnquiry" ADD CONSTRAINT "WebsiteEnquiry_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "Website"("schoolId") ON DELETE CASCADE ON UPDATE CASCADE;

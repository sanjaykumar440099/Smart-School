-- AlterTable
ALTER TABLE "Website" ADD COLUMN     "draftDesign" JSONB,
ADD COLUMN     "liveDesign" JSONB,
ALTER COLUMN "assignedTemplate" DROP NOT NULL;

-- AlterTable
ALTER TABLE "WebsiteVersion" ADD COLUMN     "design" JSONB;

-- CreateTable
CREATE TABLE "WebLayout" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "archived" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WebLayout_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebLayoutVersion" (
    "id" UUID NOT NULL,
    "layoutId" UUID NOT NULL,
    "revision" INTEGER NOT NULL,
    "design" JSONB NOT NULL,
    "actor" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebLayoutVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebsiteDesignChange" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "versionId" UUID NOT NULL,
    "actor" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WebsiteDesignChange_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WebLayoutVersion_layoutId_revision_key" ON "WebLayoutVersion"("layoutId", "revision");

-- CreateIndex
CREATE INDEX "WebsiteDesignChange_schoolId_createdAt_idx" ON "WebsiteDesignChange"("schoolId", "createdAt");

-- AddForeignKey
ALTER TABLE "WebLayoutVersion" ADD CONSTRAINT "WebLayoutVersion_layoutId_fkey" FOREIGN KEY ("layoutId") REFERENCES "WebLayout"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebsiteDesignChange" ADD CONSTRAINT "WebsiteDesignChange_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "Website"("schoolId") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebsiteDesignChange" ADD CONSTRAINT "WebsiteDesignChange_versionId_fkey" FOREIGN KEY ("versionId") REFERENCES "WebLayoutVersion"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "allowOverwrite" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "allowedContentTypes" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "description" TEXT,
ADD COLUMN     "objectCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "rateLimitPerMinute" INTEGER,
ADD COLUMN     "storageLimitBytes" BIGINT,
ADD COLUMN     "usedBytes" BIGINT NOT NULL DEFAULT 0;

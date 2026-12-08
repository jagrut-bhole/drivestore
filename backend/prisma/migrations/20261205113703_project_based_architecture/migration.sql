/*
  Warnings:

  - You are about to drop the column `bucketId` on the `apiKeys` table. All the data in the column will be lost.
  - You are about to drop the column `userId` on the `apiKeys` table. All the data in the column will be lost.
  - You are about to drop the column `rootFolderId` on the `driveAccounts` table. All the data in the column will be lost.
  - You are about to drop the column `bucketId` on the `storedObject` table. All the data in the column will be lost.
  - You are about to drop the `Bucket` table. If the table is not empty, all the data it contains will be lost.
  - A unique constraint covering the columns `[projectId,key]` on the table `storedObject` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `projectId` to the `apiKeys` table without a default value. This is not possible if the table is not empty.
  - Added the required column `projectId` to the `storedObject` table without a default value. This is not possible if the table is not empty.

*/
-- DropForeignKey
ALTER TABLE "Bucket" DROP CONSTRAINT "Bucket_driveAccountId_fkey";

-- DropForeignKey
ALTER TABLE "Bucket" DROP CONSTRAINT "Bucket_userId_fkey";

-- DropForeignKey
ALTER TABLE "apiKeys" DROP CONSTRAINT "apiKeys_bucketId_fkey";

-- DropForeignKey
ALTER TABLE "apiKeys" DROP CONSTRAINT "apiKeys_userId_fkey";

-- DropForeignKey
ALTER TABLE "storedObject" DROP CONSTRAINT "storedObject_bucketId_fkey";

-- DropIndex
DROP INDEX "apiKeys_bucketId_idx";

-- DropIndex
DROP INDEX "apiKeys_userId_idx";

-- DropIndex
DROP INDEX "storedObject_bucketId_key_key";

-- AlterTable
ALTER TABLE "apiKeys" DROP COLUMN "bucketId",
DROP COLUMN "userId",
ADD COLUMN     "projectId" UUID NOT NULL;

-- AlterTable
ALTER TABLE "driveAccounts" DROP COLUMN "rootFolderId",
ADD COLUMN     "provider" TEXT NOT NULL DEFAULT 'google';

-- AlterTable
ALTER TABLE "storedObject" DROP COLUMN "bucketId",
ADD COLUMN     "projectId" UUID NOT NULL;

-- DropTable
DROP TABLE "Bucket";

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "allowedOrigins" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "maxUploadBytes" BIGINT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projectDrives" (
    "id" UUID NOT NULL,
    "projectId" UUID NOT NULL,
    "driveAccountId" UUID NOT NULL,
    "rootFolderId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "projectDrives_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "usageHourly" (
    "projectId" UUID NOT NULL,
    "keyId" UUID NOT NULL,
    "hour" TIMESTAMP(3) NOT NULL,
    "requests" INTEGER NOT NULL DEFAULT 0,
    "ok" INTEGER NOT NULL DEFAULT 0,
    "err4xx" INTEGER NOT NULL DEFAULT 0,
    "err5xx" INTEGER NOT NULL DEFAULT 0,
    "bytesIn" BIGINT NOT NULL DEFAULT 0,
    "bytesOut" BIGINT NOT NULL DEFAULT 0,

    CONSTRAINT "usageHourly_pkey" PRIMARY KEY ("projectId","keyId","hour")
);

-- CreateIndex
CREATE INDEX "projects_userId_idx" ON "projects"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "projects_userId_name_key" ON "projects"("userId", "name");

-- CreateIndex
CREATE INDEX "projectDrives_driveAccountId_idx" ON "projectDrives"("driveAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "projectDrives_projectId_driveAccountId_key" ON "projectDrives"("projectId", "driveAccountId");

-- CreateIndex
CREATE INDEX "usageHourly_keyId_idx" ON "usageHourly"("keyId");

-- CreateIndex
CREATE INDEX "apiKeys_projectId_idx" ON "apiKeys"("projectId");

-- CreateIndex
CREATE INDEX "storedObject_projectId_idx" ON "storedObject"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "storedObject_projectId_key_key" ON "storedObject"("projectId", "key");

-- AddForeignKey
ALTER TABLE "apiKeys" ADD CONSTRAINT "apiKeys_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projectDrives" ADD CONSTRAINT "projectDrives_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "projectDrives" ADD CONSTRAINT "projectDrives_driveAccountId_fkey" FOREIGN KEY ("driveAccountId") REFERENCES "driveAccounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "storedObject" ADD CONSTRAINT "storedObject_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usageHourly" ADD CONSTRAINT "usageHourly_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "usageHourly" ADD CONSTRAINT "usageHourly_keyId_fkey" FOREIGN KEY ("keyId") REFERENCES "apiKeys"("id") ON DELETE CASCADE ON UPDATE CASCADE;

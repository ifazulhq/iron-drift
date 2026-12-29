/*
  Warnings:

  - A unique constraint covering the columns `[publicPlayerId]` on the table `players` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[displayNameNormalized]` on the table `players` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[googleSub]` on the table `players` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[email]` on the table `players` will be added. If there are existing duplicate values, this will fail.

*/
-- AlterTable
ALTER TABLE "players" ADD COLUMN     "avatarUrl" VARCHAR(512),
ADD COLUMN     "displayNameNormalized" VARCHAR(24),
ADD COLUMN     "email" VARCHAR(160),
ADD COLUMN     "googleSub" VARCHAR(128),
ADD COLUMN     "needsUsernameSetup" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "publicPlayerId" VARCHAR(16);

-- CreateIndex
CREATE UNIQUE INDEX "players_publicPlayerId_key" ON "players"("publicPlayerId");

-- CreateIndex
CREATE UNIQUE INDEX "players_displayNameNormalized_key" ON "players"("displayNameNormalized");

-- CreateIndex
CREATE UNIQUE INDEX "players_googleSub_key" ON "players"("googleSub");

-- CreateIndex
CREATE UNIQUE INDEX "players_email_key" ON "players"("email");

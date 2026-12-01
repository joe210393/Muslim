-- CreateEnum
CREATE TYPE "quiz_mail_purpose" AS ENUM ('OFFLINE', 'ONLINE');

-- AlterTable
ALTER TABLE "quiz_mail_invites" ADD COLUMN "purpose" "quiz_mail_purpose" NOT NULL DEFAULT 'OFFLINE';
ALTER TABLE "quiz_mail_invites" ADD COLUMN "organization_id" UUID;

-- CreateIndex
CREATE INDEX "quiz_mail_invites_purpose_created_at_idx" ON "quiz_mail_invites"("purpose", "created_at");

-- CreateIndex
CREATE INDEX "quiz_mail_invites_organization_id_created_at_idx" ON "quiz_mail_invites"("organization_id", "created_at");

-- AddForeignKey
ALTER TABLE "quiz_mail_invites" ADD CONSTRAINT "quiz_mail_invites_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

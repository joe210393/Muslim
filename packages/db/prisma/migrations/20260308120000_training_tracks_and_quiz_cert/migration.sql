-- CreateEnum
CREATE TYPE "training_track" AS ENUM ('BASIC', 'ADVANCED');

-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'QUIZ_CERTIFICATE';

-- AlterTable Course
ALTER TABLE "courses" ADD COLUMN "track" "training_track" NOT NULL DEFAULT 'BASIC';

-- AlterTable QuizMailInvite
ALTER TABLE "quiz_mail_invites" ADD COLUMN "track" "training_track" NOT NULL DEFAULT 'BASIC';
ALTER TABLE "quiz_mail_invites" ADD COLUMN "assembled" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "quiz_mail_invites" ADD COLUMN "certificate_no" VARCHAR(80);
ALTER TABLE "quiz_mail_invites" ADD COLUMN "certificate_issued_at" TIMESTAMPTZ(6);
ALTER TABLE "quiz_mail_invites" ADD COLUMN "certificate_issued_by_id" UUID;

-- CreateIndex
CREATE INDEX "quiz_mail_invites_track_created_at_idx" ON "quiz_mail_invites"("track", "created_at");

-- AddForeignKey
ALTER TABLE "quiz_mail_invites" ADD CONSTRAINT "quiz_mail_invites_certificate_issued_by_id_fkey" FOREIGN KEY ("certificate_issued_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

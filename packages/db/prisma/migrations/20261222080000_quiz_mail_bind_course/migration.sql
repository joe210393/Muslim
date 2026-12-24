-- AlterTable
ALTER TABLE "quiz_mail_invites" ADD COLUMN "course_id" UUID;

ALTER TABLE "quiz_mail_invites"
  ADD CONSTRAINT "quiz_mail_invites_course_id_fkey"
  FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "quiz_mail_invites_course_id_recipient_email_idx" ON "quiz_mail_invites"("course_id", "recipient_email");

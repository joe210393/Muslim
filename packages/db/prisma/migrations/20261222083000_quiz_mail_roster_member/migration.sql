-- AlterTable
ALTER TABLE "quiz_mail_invites" ADD COLUMN "roster_member_id" VARCHAR(80);
ALTER TABLE "quiz_mail_invites" ADD COLUMN "role_key" VARCHAR(40);
ALTER TABLE "quiz_mail_invites" ADD COLUMN "required_seat" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "quiz_mail_invites" ADD COLUMN "attempt_no" INTEGER NOT NULL DEFAULT 1;

CREATE INDEX "quiz_mail_invites_payment_id_roster_member_id_track_created_at_idx"
  ON "quiz_mail_invites"("payment_id", "roster_member_id", "track", "created_at");

ALTER TABLE "payment_records" ADD COLUMN "client_request_id" UUID;
CREATE UNIQUE INDEX "payment_records_organization_id_client_request_id_key"
  ON "payment_records"("organization_id", "client_request_id");

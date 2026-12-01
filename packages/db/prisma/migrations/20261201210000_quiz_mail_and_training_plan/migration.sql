-- CreateEnum
CREATE TYPE "plan_kind" AS ENUM ('VERIFICATION', 'TRAINING');

-- AlterTable
ALTER TABLE "service_plans" ADD COLUMN "kind" "plan_kind" NOT NULL DEFAULT 'VERIFICATION';

-- AlterTable
ALTER TABLE "payment_records" ADD COLUMN "kind" "plan_kind" NOT NULL DEFAULT 'VERIFICATION';

-- CreateIndex
CREATE INDEX "service_plans_kind_is_active_idx" ON "service_plans"("kind", "is_active");

-- CreateIndex
CREATE INDEX "payment_records_kind_status_idx" ON "payment_records"("kind", "status");

-- CreateTable
CREATE TABLE "quiz_mail_invites" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "recipient_email" VARCHAR(320) NOT NULL,
    "draw_count" INTEGER NOT NULL,
    "pass_count_snapshot" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "name_zh" VARCHAR(100) NOT NULL DEFAULT '',
    "name_en" VARCHAR(100) NOT NULL DEFAULT '',
    "drawn_question_ids" JSONB NOT NULL DEFAULT '[]',
    "answers" JSONB,
    "correct_count" INTEGER NOT NULL DEFAULT 0,
    "passed" BOOLEAN NOT NULL DEFAULT false,
    "entered_at" TIMESTAMPTZ(6),
    "started_at" TIMESTAMPTZ(6),
    "submitted_at" TIMESTAMPTZ(6),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "quiz_mail_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "quiz_mail_invites_token_hash_key" ON "quiz_mail_invites"("token_hash");

-- CreateIndex
CREATE INDEX "quiz_mail_invites_recipient_email_created_at_idx" ON "quiz_mail_invites"("recipient_email", "created_at");

-- CreateIndex
CREATE INDEX "quiz_mail_invites_created_at_idx" ON "quiz_mail_invites"("created_at");

-- AddForeignKey
ALTER TABLE "quiz_mail_invites" ADD CONSTRAINT "quiz_mail_invites_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

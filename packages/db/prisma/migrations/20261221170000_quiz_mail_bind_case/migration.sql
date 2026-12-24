-- AlterTable
ALTER TABLE "quiz_mail_invites" ADD COLUMN "application_id" UUID;
ALTER TABLE "quiz_mail_invites" ADD COLUMN "payment_id" UUID;

-- 舊邀請若同單位同類別只有一筆已核帳驗證案，補綁該案；多案不猜測。
UPDATE "quiz_mail_invites" AS invite
SET
  "payment_id" = matched."payment_id",
  "application_id" = matched."application_id"
FROM (
  SELECT
    payment."organization_id",
    COALESCE(
      NULLIF(payment."applicant_snapshot" ->> 'wizardCardId', ''),
      plan."wizard_card_id"
    ) AS wizard_card_id,
    payment."id" AS payment_id,
    (
      SELECT contract."application_id"
      FROM "contracts" AS contract
      WHERE contract."payment_id" = payment."id"
        AND contract."status" <> 'VOID'
        AND contract."application_id" IS NOT NULL
      ORDER BY contract."updated_at" DESC
      LIMIT 1
    ) AS application_id
  FROM "payment_records" AS payment
  JOIN "service_plans" AS plan ON plan."id" = payment."plan_id"
  WHERE payment."status" = 'PAID'
    AND payment."kind" = 'VERIFICATION'
) AS matched
WHERE invite."payment_id" IS NULL
  AND invite."organization_id" = matched."organization_id"
  AND invite."wizard_card_id" = matched.wizard_card_id
  AND (
    SELECT COUNT(*)
    FROM "payment_records" AS other
    JOIN "service_plans" AS other_plan ON other_plan."id" = other."plan_id"
    WHERE other."organization_id" = invite."organization_id"
      AND other."status" = 'PAID'
      AND other."kind" = 'VERIFICATION'
      AND COALESCE(
        NULLIF(other."applicant_snapshot" ->> 'wizardCardId', ''),
        other_plan."wizard_card_id"
      ) = invite."wizard_card_id"
  ) = 1;

ALTER TABLE "quiz_mail_invites"
  ADD CONSTRAINT "quiz_mail_invites_application_id_fkey"
  FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "quiz_mail_invites"
  ADD CONSTRAINT "quiz_mail_invites_payment_id_fkey"
  FOREIGN KEY ("payment_id") REFERENCES "payment_records"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "quiz_mail_invites_payment_id_track_created_at_idx" ON "quiz_mail_invites"("payment_id", "track", "created_at");
CREATE INDEX "quiz_mail_invites_application_id_created_at_idx" ON "quiz_mail_invites"("application_id", "created_at");

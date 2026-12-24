-- 業主流程圖：繳費期限預設 60 天。只改預設與仍停在舊預設 14 的全域設定。
-- 不回寫已產生匯款單的 due_at。
ALTER TABLE "operation_settings" ALTER COLUMN "payment_due_days" SET DEFAULT 60;
UPDATE "operation_settings" SET "payment_due_days" = 60 WHERE "payment_due_days" = 14;

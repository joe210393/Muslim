-- 合約內部確認狀態；核帳後分派承辦；round-robin 游標。
ALTER TYPE "contract_status" ADD VALUE IF NOT EXISTS 'PREPARED' BEFORE 'ISSUED';

ALTER TABLE "operation_settings"
  ADD COLUMN IF NOT EXISTS "officer_round_robin_index" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "payment_records"
  ADD COLUMN IF NOT EXISTS "assigned_officer_id" UUID;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'payment_records_assigned_officer_id_fkey'
  ) THEN
    ALTER TABLE "payment_records"
      ADD CONSTRAINT "payment_records_assigned_officer_id_fkey"
      FOREIGN KEY ("assigned_officer_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "payment_records_assigned_officer_id_idx"
  ON "payment_records"("assigned_officer_id");

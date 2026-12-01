-- 一案一約：合約綁定方案付款，避免第二筆案件沿用第一筆已簽約狀態
ALTER TABLE "contracts"
  ADD COLUMN IF NOT EXISTS "payment_id" UUID;

CREATE INDEX IF NOT EXISTS "contracts_payment_id_idx" ON "contracts"("payment_id");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'contracts_payment_id_fkey'
  ) THEN
    ALTER TABLE "contracts"
      ADD CONSTRAINT "contracts_payment_id_fkey"
      FOREIGN KEY ("payment_id") REFERENCES "payment_records"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 舊約：同一業者若只有一筆有效合約＋一筆已付款，補上綁定
UPDATE "contracts" c
SET payment_id = p.id
FROM (
  SELECT organization_id, MIN(id::text)::uuid AS id
  FROM payment_records
  WHERE status = 'PAID'
  GROUP BY organization_id
  HAVING COUNT(*) = 1
) p
WHERE c.payment_id IS NULL
  AND c.status <> 'VOID'
  AND c.organization_id = p.organization_id
  AND (
    SELECT COUNT(*) FROM contracts x
    WHERE x.organization_id = c.organization_id AND x.status <> 'VOID'
  ) = 1;

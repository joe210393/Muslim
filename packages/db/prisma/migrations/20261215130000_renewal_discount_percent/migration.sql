-- 全域營運設定：無異動續約折扣％（預設 0＝不折，管理員可在全域設定調整）
ALTER TABLE "operation_settings"
  ADD COLUMN "renewal_discount_percent" INTEGER NOT NULL DEFAULT 0;

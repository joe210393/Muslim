-- 方案對齊選方案示意：類別卡 id ＋ 細項 sizeMatch（座位數／房數等）
ALTER TABLE "service_plans" ADD COLUMN IF NOT EXISTS "wizard_card_id" VARCHAR(40);
ALTER TABLE "service_plans" ADD COLUMN IF NOT EXISTS "size_match" VARCHAR(40);

CREATE INDEX IF NOT EXISTS "service_plans_wizard_card_id_size_match_idx"
  ON "service_plans"("wizard_card_id", "size_match");

-- 依既有官方方案名稱回填（廚房／餐廳分開；舊「穆斯林友善餐廳」對友善餐廳卡）
UPDATE "service_plans" SET "wizard_card_id" = 'kitchen', "size_match" = NULL
  WHERE "name" = 'Halal廚房' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'frest', "size_match" = '40人以下'
  WHERE "name" = '穆斯林友善餐廳（容納量 40 人以下）' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'frest', "size_match" = '40人以上'
  WHERE "name" = '穆斯林友善餐廳（容納量 40 人以上）' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'hotel', "size_match" = '8間以下'
  WHERE "name" = '穆斯林友善旅宿（民宿）' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'hotel', "size_match" = '50間以下'
  WHERE "name" = '穆斯林友善旅宿（旅館 50 間以下）' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'hotel', "size_match" = '50間以上'
  WHERE "name" = '穆斯林友善旅宿（旅館 50 間以上）' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'env', "size_match" = NULL
  WHERE "name" = '穆斯林友善環境' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'exp', "size_match" = NULL
  WHERE "name" = '穆斯林友善體驗活動' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'shop', "size_match" = NULL
  WHERE "name" = '穆斯林友善商店' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'travel', "size_match" = NULL
  WHERE "name" = '穆斯林友善旅行社' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "service_plans" SET "wizard_card_id" = 'prod', "size_match" = NULL
  WHERE "name" IN ('Halal產線／食用品', 'Halal 產品') AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');

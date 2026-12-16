-- 申請表身分＝選方案卡：ApplicationCategory.wizard_card_id；CAT_01 拆成廚房／餐廳／友善三列。

ALTER TABLE "application_categories" ADD COLUMN IF NOT EXISTS "wizard_card_id" VARCHAR(40);

-- 舊 CAT_01 列改為友善餐廳卡（預設；實際案件稍後依 applyType 遷走）
UPDATE "application_categories"
SET
  "code" = 'CAT_01F',
  "name" = '穆斯林友善餐廳',
  "description" = '部分菜單為 Halal，廚具設備與 Halal 備餐有區隔。',
  "display_order" = 3,
  "wizard_card_id" = 'frest'
WHERE "code" = 'CAT_01';

-- 若已有 CAT_01F（重複執行安全），只補 wizard_card_id
UPDATE "application_categories"
SET "wizard_card_id" = COALESCE("wizard_card_id", 'frest'), "display_order" = 3
WHERE "code" = 'CAT_01F';

INSERT INTO "application_categories" ("id", "code", "name", "description", "is_active", "display_order", "wizard_card_id")
SELECT gen_random_uuid(), 'CAT_01K', 'Halal廚房', '如麵包店或中央廚房或工作間，無餐飲內用座位。', true, 1, 'kitchen'
WHERE NOT EXISTS (SELECT 1 FROM "application_categories" WHERE "code" = 'CAT_01K');

INSERT INTO "application_categories" ("id", "code", "name", "description", "is_active", "display_order", "wizard_card_id")
SELECT gen_random_uuid(), 'CAT_01R', 'Halal餐廳', '全菜單僅供穆斯林可食用，廚務為全 Halal。', true, 2, 'rest'
WHERE NOT EXISTS (SELECT 1 FROM "application_categories" WHERE "code" = 'CAT_01R');

-- 其餘類別補上卡 slug
UPDATE "application_categories" SET "wizard_card_id" = 'prod', "display_order" = 9 WHERE "code" = 'CAT_02' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "application_categories" SET "wizard_card_id" = 'hotel', "display_order" = 4 WHERE "code" = 'CAT_03' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "application_categories" SET "wizard_card_id" = 'shop', "display_order" = 7 WHERE "code" = 'CAT_04' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "application_categories" SET "wizard_card_id" = 'travel', "display_order" = 8 WHERE "code" = 'CAT_05' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "application_categories" SET "wizard_card_id" = 'env', "display_order" = 5 WHERE "code" = 'CAT_06' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');
UPDATE "application_categories" SET "wizard_card_id" = 'exp', "display_order" = 6 WHERE "code" = 'CAT_07' AND ("wizard_card_id" IS NULL OR "wizard_card_id" = '');

-- 新卡若尚無表單版本：從友善餐廳（或舊 CAT_01）最新版複製
INSERT INTO "category_form_versions" ("id", "category_id", "version", "configuration_status", "definition", "created_at")
SELECT gen_random_uuid(), k.id, 1, src.configuration_status, src.definition, NOW()
FROM "application_categories" k
CROSS JOIN LATERAL (
  SELECT v.configuration_status, v.definition
  FROM "category_form_versions" v
  JOIN "application_categories" c ON c.id = v.category_id
  WHERE c.code IN ('CAT_01F', 'CAT_01')
  ORDER BY CASE c.code WHEN 'CAT_01F' THEN 0 ELSE 1 END, v.version DESC
  LIMIT 1
) src
WHERE k.code = 'CAT_01K'
  AND NOT EXISTS (SELECT 1 FROM "category_form_versions" WHERE category_id = k.id);

INSERT INTO "category_form_versions" ("id", "category_id", "version", "configuration_status", "definition", "created_at")
SELECT gen_random_uuid(), r.id, 1, src.configuration_status, src.definition, NOW()
FROM "application_categories" r
CROSS JOIN LATERAL (
  SELECT v.configuration_status, v.definition
  FROM "category_form_versions" v
  JOIN "application_categories" c ON c.id = v.category_id
  WHERE c.code IN ('CAT_01F', 'CAT_01')
  ORDER BY CASE c.code WHEN 'CAT_01F' THEN 0 ELSE 1 END, v.version DESC
  LIMIT 1
) src
WHERE r.code = 'CAT_01R'
  AND NOT EXISTS (SELECT 1 FROM "category_form_versions" WHERE category_id = r.id);

-- 舊 CAT_01／CAT_01F 案件依 applyType／checks 遷到對應卡（表單版本改綁目標卡最新版）
WITH target AS (
  SELECT c.id AS category_id, c.code,
    (SELECT v.id FROM "category_form_versions" v WHERE v.category_id = c.id ORDER BY v.version DESC LIMIT 1) AS form_version_id
  FROM "application_categories" c
  WHERE c.code IN ('CAT_01K', 'CAT_01R', 'CAT_01F')
),
src AS (
  SELECT id FROM "application_categories" WHERE code IN ('CAT_01', 'CAT_01F')
)
UPDATE "applications" a
SET
  "category_id" = t.category_id,
  "category_form_version_id" = COALESCE(t.form_version_id, a.category_form_version_id)
FROM target t
WHERE a.category_id IN (SELECT id FROM src)
  AND t.code = 'CAT_01K'
  AND (
    a.form_data->>'applyType' = 'halal_kitchen'
    OR (
      COALESCE(a.form_data->>'checkHalalKitchen', 'false') IN ('true', 'True')
      AND COALESCE(a.form_data->>'checkHalalRestaurant', 'false') NOT IN ('true', 'True')
      AND COALESCE(a.form_data->>'checkMuslimFriendlyRestaurant', 'false') NOT IN ('true', 'True')
    )
  );

WITH target AS (
  SELECT c.id AS category_id, c.code,
    (SELECT v.id FROM "category_form_versions" v WHERE v.category_id = c.id ORDER BY v.version DESC LIMIT 1) AS form_version_id
  FROM "application_categories" c
  WHERE c.code = 'CAT_01R'
),
src AS (
  SELECT id FROM "application_categories" WHERE code IN ('CAT_01', 'CAT_01F')
)
UPDATE "applications" a
SET
  "category_id" = t.category_id,
  "category_form_version_id" = COALESCE(t.form_version_id, a.category_form_version_id)
FROM target t
WHERE a.category_id IN (SELECT id FROM src)
  AND (
    a.form_data->>'applyType' = 'halal_restaurant'
    OR COALESCE(a.form_data->>'checkHalalRestaurant', 'false') IN ('true', 'True')
  );

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'application_categories_wizard_card_id_key'
  ) THEN
    ALTER TABLE "application_categories"
      ADD CONSTRAINT "application_categories_wizard_card_id_key" UNIQUE ("wizard_card_id");
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "application_categories_wizard_card_id_idx"
  ON "application_categories" ("wizard_card_id");

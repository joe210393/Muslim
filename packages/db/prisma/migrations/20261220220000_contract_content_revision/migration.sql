-- 合約文件版次：修改後舊 PDF 不得直接當成最新版上傳。
ALTER TABLE "contracts" ADD COLUMN "content_revision" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "contracts" ADD COLUMN "downloaded_content_revision" INTEGER NOT NULL DEFAULT 0;

-- 既有已發出或已簽署合約視為已下載目前版次，避免部署後卡住未改內容的上傳。
UPDATE "contracts"
SET "downloaded_content_revision" = "content_revision"
WHERE "status" IN ('ISSUED', 'SIGNED', 'RENEWED', 'NOT_RENEWED');

-- 同一範本代碼只保留最新版為啟用，供新案件預設使用。
UPDATE "contract_templates" AS t
SET "is_active" = (
  t."revision" = (
    SELECT MAX(x."revision") FROM "contract_templates" AS x WHERE x."code" = t."code"
  )
);

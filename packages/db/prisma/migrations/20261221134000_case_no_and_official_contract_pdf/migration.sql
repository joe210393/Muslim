-- AlterTable
ALTER TABLE "payment_records" ADD COLUMN "case_no" VARCHAR(32);

-- 已有申請編號的付款沿用原案件編號，不重編。
UPDATE "payment_records" AS payment
SET "case_no" = application."application_no"
FROM "contracts" AS contract
JOIN "applications" AS application ON application."id" = contract."application_id"
WHERE contract."payment_id" = payment."id"
  AND contract."status" <> 'VOID'
  AND payment."case_no" IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM "payment_records" AS other
    WHERE other."case_no" = application."application_no"
  );

CREATE UNIQUE INDEX "payment_records_case_no_key" ON "payment_records"("case_no");

-- AlterTable
ALTER TABLE "contracts" ADD COLUMN "official_pdf_file_id" UUID;

CREATE UNIQUE INDEX "contracts_official_pdf_file_id_key" ON "contracts"("official_pdf_file_id");

ALTER TABLE "contracts"
  ADD CONSTRAINT "contracts_official_pdf_file_id_fkey"
  FOREIGN KEY ("official_pdf_file_id") REFERENCES "file_objects"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

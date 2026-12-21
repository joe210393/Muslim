-- AlterTable
ALTER TABLE "certifications" ADD COLUMN "starts_on_date" CHAR(10);

-- 舊證書沒有獨立生效日時，先等於核發日，不改到期日與已核發快照。
UPDATE "certifications"
SET "starts_on_date" = "issued_on_date"
WHERE "starts_on_date" IS NULL;

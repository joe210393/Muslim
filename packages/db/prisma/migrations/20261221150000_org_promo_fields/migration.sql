-- AlterEnum
ALTER TYPE "organization_document_kind" ADD VALUE IF NOT EXISTS 'PROMO_PHOTO';

-- AlterTable
ALTER TABLE "organizations" ADD COLUMN "promo_intro_zh" VARCHAR(300);
ALTER TABLE "organizations" ADD COLUMN "promo_intro_en" VARCHAR(300);

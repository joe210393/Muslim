-- AlterTable
ALTER TABLE "organizations" ADD COLUMN "company_scale" VARCHAR(100);
ALTER TABLE "organizations" ADD COLUMN "category_staff" JSONB NOT NULL DEFAULT '{}';

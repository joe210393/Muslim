-- CreateEnum
CREATE TYPE "organization_document_kind" AS ENUM ('BUSINESS_REGISTRATION', 'INDUSTRY_LICENSE', 'OTHER');

-- AlterTable organizations
ALTER TABLE "organizations" ADD COLUMN "organization_name_en" VARCHAR(200);
ALTER TABLE "organizations" ADD COLUMN "address_en" VARCHAR(300);
ALTER TABLE "organizations" ADD COLUMN "business_registration_name" VARCHAR(200);
ALTER TABLE "organizations" ADD COLUMN "business_registration_address" VARCHAR(300);

-- AlterTable organization_documents
ALTER TABLE "organization_documents" ADD COLUMN "kind" "organization_document_kind" NOT NULL DEFAULT 'OTHER';

CREATE INDEX "organization_documents_organization_id_kind_idx" ON "organization_documents"("organization_id", "kind");

-- 營業登記／行業許可證每單位各限一份
CREATE UNIQUE INDEX "organization_documents_org_kind_unique"
  ON "organization_documents"("organization_id", "kind")
  WHERE "kind" IN ('BUSINESS_REGISTRATION', 'INDUSTRY_LICENSE');

-- AlterTable applications
ALTER TABLE "applications" ADD COLUMN "business_registration_name_snapshot" VARCHAR(200);
ALTER TABLE "applications" ADD COLUMN "business_registration_address_snapshot" VARCHAR(300);

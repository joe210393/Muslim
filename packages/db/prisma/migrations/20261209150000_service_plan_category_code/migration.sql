-- AlterTable
ALTER TABLE "service_plans" ADD COLUMN "category_code" VARCHAR(16);

-- CreateIndex
CREATE INDEX "service_plans_category_code_idx" ON "service_plans"("category_code");

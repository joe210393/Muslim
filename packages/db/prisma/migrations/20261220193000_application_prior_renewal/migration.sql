-- AlterTable
ALTER TABLE "applications" ADD COLUMN "prior_application_id" UUID;

-- CreateIndex
CREATE INDEX "applications_prior_application_id_idx" ON "applications"("prior_application_id");

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_prior_application_id_fkey" FOREIGN KEY ("prior_application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "renewal_cases" ADD COLUMN "resulting_application_id" UUID;
ALTER TABLE "renewal_cases" ADD COLUMN "completed_at" TIMESTAMPTZ(6);

-- CreateIndex
CREATE UNIQUE INDEX "renewal_cases_resulting_application_id_key" ON "renewal_cases"("resulting_application_id");

-- CreateIndex
CREATE INDEX "renewal_cases_completed_at_idx" ON "renewal_cases"("completed_at");

-- AddForeignKey
ALTER TABLE "renewal_cases" ADD CONSTRAINT "renewal_cases_certification_id_fkey" FOREIGN KEY ("certification_id") REFERENCES "certifications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "renewal_cases" ADD CONSTRAINT "renewal_cases_resulting_application_id_fkey" FOREIGN KEY ("resulting_application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

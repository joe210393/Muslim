-- CreateEnum
CREATE TYPE "renewal_intent_status" AS ENUM ('PENDING_REMIND', 'WILL_RENEW', 'DEFERRED', 'DECLINED');

-- CreateEnum
CREATE TYPE "renewal_survey_status" AS ENUM ('NONE', 'DRAFT', 'SUBMITTED');

-- CreateTable
CREATE TABLE "renewal_cases" (
    "id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "certification_id" UUID,
    "contract_id" UUID,
    "prior_payment_id" UUID,
    "certificate_no" VARCHAR(64) NOT NULL,
    "certificate_issued_on" CHAR(10) NOT NULL,
    "certificate_valid_until" CHAR(10) NOT NULL,
    "plan_summary_label" VARCHAR(300) NOT NULL DEFAULT '',
    "prior_details" JSONB NOT NULL DEFAULT '{}',
    "intent_status" "renewal_intent_status" NOT NULL DEFAULT 'PENDING_REMIND',
    "decline_reason" VARCHAR(80),
    "next_remind_on" CHAR(10),
    "survey_status" "renewal_survey_status" NOT NULL DEFAULT 'NONE',
    "survey_answers" JSONB,
    "survey_submitted_at" TIMESTAMPTZ(6),
    "resulting_payment_id" UUID,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "renewal_cases_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "renewal_cases_certification_id_key" ON "renewal_cases"("certification_id");

-- CreateIndex
CREATE INDEX "renewal_cases_organization_id_intent_status_idx" ON "renewal_cases"("organization_id", "intent_status");

-- CreateIndex
CREATE INDEX "renewal_cases_organization_id_certificate_valid_until_idx" ON "renewal_cases"("organization_id", "certificate_valid_until");

-- CreateIndex
CREATE INDEX "renewal_cases_next_remind_on_idx" ON "renewal_cases"("next_remind_on");

-- AddForeignKey
ALTER TABLE "renewal_cases" ADD CONSTRAINT "renewal_cases_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 問卷營運：題庫、續約成效定義、已送出答卷快照

CREATE TYPE "survey_question_type" AS ENUM ('SINGLE', 'MULTI', 'TEXT', 'MATRIX_NUMBER', 'CHECKBOX');

CREATE TABLE "survey_questions" (
    "id" UUID NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "label" VARCHAR(200) NOT NULL,
    "type" "survey_question_type" NOT NULL,
    "options" JSONB NOT NULL DEFAULT '[]',
    "required" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "survey_questions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "survey_questions_key_key" ON "survey_questions"("key");
CREATE INDEX "survey_questions_sort_order_key_idx" ON "survey_questions"("sort_order", "key");

CREATE TABLE "survey_definitions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "lede" VARCHAR(500) NOT NULL DEFAULT '',
    "question_keys" JSONB NOT NULL DEFAULT '[]',
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "survey_definitions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "survey_definitions_code_key" ON "survey_definitions"("code");

CREATE TABLE "renewal_survey_responses" (
    "id" UUID NOT NULL,
    "renewal_case_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "definition_version" INTEGER NOT NULL,
    "answers" JSONB NOT NULL,
    "organization_name" VARCHAR(200) NOT NULL,
    "tax_id" VARCHAR(32),
    "certificate_no" VARCHAR(64) NOT NULL,
    "certificate_valid_until" CHAR(10) NOT NULL,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "renewal_survey_responses_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "renewal_survey_responses_renewal_case_id_key" ON "renewal_survey_responses"("renewal_case_id");
CREATE INDEX "renewal_survey_responses_organization_id_submitted_at_idx" ON "renewal_survey_responses"("organization_id", "submitted_at");
CREATE INDEX "renewal_survey_responses_submitted_at_idx" ON "renewal_survey_responses"("submitted_at");

ALTER TABLE "renewal_survey_responses"
  ADD CONSTRAINT "renewal_survey_responses_renewal_case_id_fkey"
  FOREIGN KEY ("renewal_case_id") REFERENCES "renewal_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "renewal_survey_responses"
  ADD CONSTRAINT "renewal_survey_responses_organization_id_fkey"
  FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

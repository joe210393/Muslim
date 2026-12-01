-- 一般課測驗與基礎課題庫／門檻分開
ALTER TABLE "training_policies"
  ADD COLUMN IF NOT EXISTS "course_quiz_draw_count" INTEGER NOT NULL DEFAULT 5,
  ADD COLUMN IF NOT EXISTS "course_quiz_pass_count" INTEGER NOT NULL DEFAULT 4;

CREATE TABLE IF NOT EXISTS "course_questions" (
  "id" UUID NOT NULL,
  "prompt" VARCHAR(1000) NOT NULL,
  "options" JSONB NOT NULL,
  "correct_index" INTEGER NOT NULL,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_questions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "course_questions_is_active_sort_order_idx"
  ON "course_questions"("is_active", "sort_order");

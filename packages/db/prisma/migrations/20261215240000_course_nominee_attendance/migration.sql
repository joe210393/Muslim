-- 線下學員出席：勾選後寫認可時數並寄信
ALTER TABLE "course_completion_nominees" ADD COLUMN IF NOT EXISTS "attended" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "course_completion_nominees" ADD COLUMN IF NOT EXISTS "attended_at" TIMESTAMPTZ(6);
ALTER TABLE "course_completion_nominees" ADD COLUMN IF NOT EXISTS "recognized_minutes" INTEGER NOT NULL DEFAULT 0;

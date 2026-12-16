-- 學員名單：單位／職稱／電話（報名必填）
ALTER TABLE "course_completion_nominees" ADD COLUMN IF NOT EXISTS "organization_unit" VARCHAR(200) NOT NULL DEFAULT '';
ALTER TABLE "course_completion_nominees" ADD COLUMN IF NOT EXISTS "job_title" VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE "course_completion_nominees" ADD COLUMN IF NOT EXISTS "phone" VARCHAR(40) NOT NULL DEFAULT '';
ALTER TABLE "course_completion_nominees" ALTER COLUMN "name_en" SET DEFAULT '';

-- 線上課程可標示隨到隨學（不綁固定上課時段）。
ALTER TABLE "courses" ADD COLUMN "self_paced" BOOLEAN NOT NULL DEFAULT false;

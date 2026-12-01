-- 現場複審預約時間：初審通過時指定，之後可調整
ALTER TABLE "applications"
  ADD COLUMN IF NOT EXISTS "site_review_scheduled_at" TIMESTAMPTZ(6);

CREATE INDEX IF NOT EXISTS "applications_site_review_scheduled_at_idx"
  ON "applications"("site_review_scheduled_at");

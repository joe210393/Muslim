-- 線上課程連結改為可填 YouTube 或會議網址；加長欄位避免 Zoom／Teams 連結被截斷。
ALTER TABLE "courses" ALTER COLUMN "youtube_url" SET DATA TYPE VARCHAR(1000);

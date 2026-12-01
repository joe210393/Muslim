-- 類別介紹改為甲方驗證介紹文案：由 API ensureContent 在啟動時依 DEFAULT_EDITORIAL 覆寫
-- （僅 note 空白／official-icd-v1／或舊「依…申請表」示範文）。此 migration 只標記待同步。
UPDATE "editorial_entries"
SET note = CASE
  WHEN note IS NULL OR note = '' OR body LIKE '%依%申請表%' THEN 'pending-official-icd-v1'
  ELSE note
END
WHERE kind = 'CATEGORY_INTRO';

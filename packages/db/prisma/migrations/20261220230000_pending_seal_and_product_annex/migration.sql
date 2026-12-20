-- 業者上傳蓋章 PDF 後先進入未核簽約，承辦確認後才已簽約。既有已簽約紀錄不回寫。
ALTER TYPE "contract_status" ADD VALUE IF NOT EXISTS 'PENDING_SEAL' AFTER 'ISSUED';

-- 產品證書附件與證書一併保存，避免之後改申請資料造成清單不一致。
ALTER TABLE "certifications" ADD COLUMN IF NOT EXISTS "product_annex" JSONB;

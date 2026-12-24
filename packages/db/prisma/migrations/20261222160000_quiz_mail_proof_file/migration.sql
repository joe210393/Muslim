-- 正式測驗個人證明：保存實際寄出的 PDF 原檔。歷史缺檔保持空值，不重寄、不重新編號、不補造。
ALTER TABLE "quiz_mail_invites" ADD COLUMN "proof_file_id" UUID;
ALTER TABLE "quiz_mail_invites" ADD COLUMN "proof_original_name" VARCHAR(255);

CREATE UNIQUE INDEX "quiz_mail_invites_proof_file_id_key" ON "quiz_mail_invites"("proof_file_id");

ALTER TABLE "quiz_mail_invites" ADD CONSTRAINT "quiz_mail_invites_proof_file_id_fkey" FOREIGN KEY ("proof_file_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

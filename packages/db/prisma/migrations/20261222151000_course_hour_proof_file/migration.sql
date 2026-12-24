-- 完課時數證明：保存實際寄出的 PDF 原檔。歷史缺檔保持空值，不重寄、不重新編號。
ALTER TABLE "course_completion_nominees" ADD COLUMN "proof_file_id" UUID;
ALTER TABLE "course_completion_nominees" ADD COLUMN "proof_original_name" VARCHAR(255);
ALTER TABLE "course_completion_nominees" ADD COLUMN "proof_category_id" VARCHAR(40);
ALTER TABLE "course_completion_nominees" ADD COLUMN "proof_category_label" VARCHAR(80);

CREATE UNIQUE INDEX "course_completion_nominees_proof_file_id_key" ON "course_completion_nominees"("proof_file_id");

ALTER TABLE "course_completion_nominees" ADD CONSTRAINT "course_completion_nominees_proof_file_id_fkey" FOREIGN KEY ("proof_file_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

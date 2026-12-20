-- AlterTable
ALTER TABLE "operation_settings" ADD COLUMN "remit_branch_name" VARCHAR(80) NOT NULL DEFAULT '';
ALTER TABLE "operation_settings" ADD COLUMN "remit_bank_code" VARCHAR(16) NOT NULL DEFAULT '';

-- AlterTable
ALTER TABLE "payment_records" ADD COLUMN "remittance_snapshot" JSONB;

-- 已開立匯款單的舊資料凍結目前收款設定，之後改設定不回寫這些單。
UPDATE "payment_records" AS payment
SET "remittance_snapshot" = jsonb_build_object(
  'bankName', setting."remit_bank_name",
  'branchName', setting."remit_branch_name",
  'bankCode', setting."remit_bank_code",
  'accountNo', setting."remit_account_no",
  'accountName', setting."remit_account_name"
)
FROM "operation_settings" AS setting
WHERE setting."id" = 'default'
  AND payment."status" <> 'QUOTED'
  AND payment."remittance_snapshot" IS NULL;

-- CreateTable
CREATE TABLE "contract_seal_returns" (
    "id" UUID NOT NULL,
    "contract_id" UUID NOT NULL,
    "pdf_file_id" UUID,
    "content_revision" INTEGER NOT NULL,
    "uploaded_at" TIMESTAMPTZ(6),
    "returned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "returned_by_id" UUID NOT NULL,
    "reason_code" VARCHAR(40) NOT NULL,
    "reason_note" VARCHAR(300) NOT NULL DEFAULT '',

    CONSTRAINT "contract_seal_returns_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "contract_seal_returns_contract_id_returned_at_idx" ON "contract_seal_returns"("contract_id", "returned_at");

ALTER TABLE "contract_seal_returns" ADD CONSTRAINT "contract_seal_returns_contract_id_fkey" FOREIGN KEY ("contract_id") REFERENCES "contracts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "contract_seal_returns" ADD CONSTRAINT "contract_seal_returns_pdf_file_id_fkey" FOREIGN KEY ("pdf_file_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "contract_seal_returns" ADD CONSTRAINT "contract_seal_returns_returned_by_id_fkey" FOREIGN KEY ("returned_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

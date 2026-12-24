-- 案件資訊框文字：只存覆寫。未寫入的情境沿用程式預設原文。
CREATE TABLE "case_info_copy_settings" (
    "id" VARCHAR(32) NOT NULL DEFAULT 'default',
    "copies" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 1,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "case_info_copy_settings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "case_info_copy_settings" ("id", "copies", "version", "updated_at")
VALUES ('default', '{}', 1, CURRENT_TIMESTAMP);

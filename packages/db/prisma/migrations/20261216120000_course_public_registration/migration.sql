-- 公開分享連結報名（不需業者帳號）
CREATE TABLE "course_public_registrations" (
    "id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "name_zh" VARCHAR(100) NOT NULL,
    "organization_unit" VARCHAR(200) NOT NULL DEFAULT '',
    "job_title" VARCHAR(100) NOT NULL DEFAULT '',
    "phone" VARCHAR(40) NOT NULL DEFAULT '',
    "email" VARCHAR(320) NOT NULL,
    "attended" BOOLEAN NOT NULL DEFAULT false,
    "attended_at" TIMESTAMPTZ(6),
    "recognized_minutes" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_public_registrations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "course_public_registrations_course_id_email_key" ON "course_public_registrations"("course_id", "email");
CREATE INDEX "course_public_registrations_course_id_created_at_idx" ON "course_public_registrations"("course_id", "created_at");

ALTER TABLE "course_public_registrations" ADD CONSTRAINT "course_public_registrations_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

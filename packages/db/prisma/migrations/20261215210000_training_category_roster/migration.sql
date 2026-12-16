-- AlterTable
ALTER TABLE "courses" ADD COLUMN "wizard_card_id" VARCHAR(40);

-- AlterTable
ALTER TABLE "quiz_mail_invites" ADD COLUMN "wizard_card_id" VARCHAR(40);

-- AlterTable
ALTER TABLE "course_questions" ADD COLUMN "wizard_card_id" VARCHAR(40);
ALTER TABLE "course_questions" ADD COLUMN "track" "training_track" NOT NULL DEFAULT 'BASIC';

-- CreateTable
CREATE TABLE "course_completion_nominees" (
    "id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "course_id" UUID NOT NULL,
    "organization_id" UUID NOT NULL,
    "name_zh" VARCHAR(100) NOT NULL,
    "name_en" VARCHAR(100) NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "certificate_no" VARCHAR(80),
    "certificate_issued_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_completion_nominees_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "course_completion_nominees_certificate_no_key" ON "course_completion_nominees"("certificate_no");
CREATE INDEX "course_completion_nominees_enrollment_id_idx" ON "course_completion_nominees"("enrollment_id");
CREATE INDEX "course_completion_nominees_course_id_organization_id_idx" ON "course_completion_nominees"("course_id", "organization_id");
CREATE INDEX "courses_wizard_card_id_track_delivery_idx" ON "courses"("wizard_card_id", "track", "delivery");
CREATE INDEX "quiz_mail_invites_organization_id_wizard_card_id_track_crea_idx" ON "quiz_mail_invites"("organization_id", "wizard_card_id", "track", "created_at");
CREATE INDEX "course_questions_wizard_card_id_track_is_active_idx" ON "course_questions"("wizard_card_id", "track", "is_active");

-- AddForeignKey
ALTER TABLE "course_completion_nominees" ADD CONSTRAINT "course_completion_nominees_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "course_completion_nominees" ADD CONSTRAINT "course_completion_nominees_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "course_completion_nominees" ADD CONSTRAINT "course_completion_nominees_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AlterEnum
ALTER TYPE "notification_type" ADD VALUE 'QUIZ_INVITE';

-- CreateTable
CREATE TABLE "course_quiz_invites" (
    "id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "draw_count" INTEGER NOT NULL,
    "pass_count_snapshot" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "used_at" TIMESTAMPTZ(6),
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_quiz_invites_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "course_quiz_invites_token_hash_key" ON "course_quiz_invites"("token_hash");

-- CreateIndex
CREATE INDEX "course_quiz_invites_enrollment_id_created_at_idx" ON "course_quiz_invites"("enrollment_id", "created_at");

-- CreateIndex
CREATE INDEX "course_quiz_invites_user_id_created_at_idx" ON "course_quiz_invites"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "course_quiz_invites" ADD CONSTRAINT "course_quiz_invites_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_quiz_invites" ADD CONSTRAINT "course_quiz_invites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_quiz_invites" ADD CONSTRAINT "course_quiz_invites_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

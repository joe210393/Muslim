-- AlterTable
ALTER TABLE "courses" ADD COLUMN "require_login_to_enroll" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "authorized_resources" (
    "id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(500) NOT NULL DEFAULT '',
    "file_id" UUID NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_published" BOOLEAN NOT NULL DEFAULT true,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "authorized_resources_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "authorized_resources_file_id_key" ON "authorized_resources"("file_id");

-- CreateIndex
CREATE INDEX "authorized_resources_is_published_sort_order_idx" ON "authorized_resources"("is_published", "sort_order");

-- AddForeignKey
ALTER TABLE "authorized_resources" ADD CONSTRAINT "authorized_resources_file_id_fkey" FOREIGN KEY ("file_id") REFERENCES "file_objects"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "authorized_resources" ADD CONSTRAINT "authorized_resources_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

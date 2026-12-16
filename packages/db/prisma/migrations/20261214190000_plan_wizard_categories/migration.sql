-- CreateTable
CREATE TABLE "plan_wizard_categories" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(40) NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(500) NOT NULL DEFAULT '',
    "category_code" VARCHAR(16) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "fields" JSONB NOT NULL DEFAULT '[]',
    "require_kitchen_staff" BOOLEAN NOT NULL DEFAULT false,
    "require_lodging_staff" BOOLEAN NOT NULL DEFAULT false,
    "version" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "plan_wizard_categories_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "plan_wizard_categories_slug_key" ON "plan_wizard_categories"("slug");

-- CreateIndex
CREATE INDEX "plan_wizard_categories_is_active_sort_order_idx" ON "plan_wizard_categories"("is_active", "sort_order");

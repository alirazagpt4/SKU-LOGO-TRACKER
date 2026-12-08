-- CreateEnum
CREATE TYPE "SocialQaStatus" AS ENUM ('pending', 'approved', 'rejected');

-- AlterTable
ALTER TABLE "articles" ADD COLUMN     "article_qa_done" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "article_qa_done_at" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "content_types" (
    "id" UUID NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "content_types_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "social_work_order_items" (
    "id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "content_type_id" UUID NOT NULL,
    "qa_status" "SocialQaStatus" NOT NULL DEFAULT 'pending',
    "qa_approved_at" TIMESTAMPTZ(6),
    "qa_approved_by" UUID,
    "qa_rejected_at" TIMESTAMPTZ(6),
    "qa_rejected_by" UUID,
    "qa_note" TEXT,
    "post_link" TEXT,
    "live_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "social_work_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "content_types_key_key" ON "content_types"("key");

-- CreateIndex
CREATE INDEX "content_types_active_sort_order_idx" ON "content_types"("active", "sort_order");

-- CreateIndex
CREATE INDEX "social_work_order_items_article_id_idx" ON "social_work_order_items"("article_id");

-- CreateIndex
CREATE INDEX "social_work_order_items_work_order_id_idx" ON "social_work_order_items"("work_order_id");

-- CreateIndex
CREATE INDEX "social_work_order_items_content_type_id_idx" ON "social_work_order_items"("content_type_id");

-- CreateIndex
CREATE UNIQUE INDEX "social_work_order_items_work_order_id_article_id_content_ty_key" ON "social_work_order_items"("work_order_id", "article_id", "content_type_id");

-- AddForeignKey
ALTER TABLE "content_types" ADD CONSTRAINT "content_types_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_work_order_items" ADD CONSTRAINT "social_work_order_items_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_work_order_items" ADD CONSTRAINT "social_work_order_items_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_work_order_items" ADD CONSTRAINT "social_work_order_items_content_type_id_fkey" FOREIGN KEY ("content_type_id") REFERENCES "content_types"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_work_order_items" ADD CONSTRAINT "social_work_order_items_qa_approved_by_fkey" FOREIGN KEY ("qa_approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "social_work_order_items" ADD CONSTRAINT "social_work_order_items_qa_rejected_by_fkey" FOREIGN KEY ("qa_rejected_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- CreateEnum
CREATE TYPE "ShootContentType" AS ENUM ('web_shoot', 'ai_shoot');

-- AlterEnum
BEGIN;
CREATE TYPE "WorkOrderCategory_new" AS ENUM ('social_media', 'web_shoot');
ALTER TABLE "work_orders" ALTER COLUMN "category" TYPE "WorkOrderCategory_new" USING ("category"::text::"WorkOrderCategory_new");
ALTER TYPE "WorkOrderCategory" RENAME TO "WorkOrderCategory_old";
ALTER TYPE "WorkOrderCategory_new" RENAME TO "WorkOrderCategory";
DROP TYPE "public"."WorkOrderCategory_old";
COMMIT;

-- CreateTable
CREATE TABLE "shoot_work_order_items" (
    "id" UUID NOT NULL,
    "work_order_id" UUID NOT NULL,
    "article_id" UUID NOT NULL,
    "agency_id" UUID NOT NULL,
    "shoot_type" "ShootContentType" NOT NULL,
    "size" TEXT,
    "color" TEXT,
    "price" DOUBLE PRECISION,
    "qa_status" "SocialQaStatus" NOT NULL DEFAULT 'pending',
    "qa_approved_at" TIMESTAMPTZ(6),
    "qa_approved_by" UUID,
    "qa_rejected_at" TIMESTAMPTZ(6),
    "qa_rejected_by" UUID,
    "qa_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "shoot_work_order_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "shoot_work_order_items_article_id_idx" ON "shoot_work_order_items"("article_id");

-- CreateIndex
CREATE INDEX "shoot_work_order_items_work_order_id_idx" ON "shoot_work_order_items"("work_order_id");

-- CreateIndex
CREATE INDEX "shoot_work_order_items_agency_id_idx" ON "shoot_work_order_items"("agency_id");

-- CreateIndex
CREATE UNIQUE INDEX "shoot_work_order_items_work_order_id_article_id_shoot_type_key" ON "shoot_work_order_items"("work_order_id", "article_id", "shoot_type");

-- AddForeignKey
ALTER TABLE "shoot_work_order_items" ADD CONSTRAINT "shoot_work_order_items_work_order_id_fkey" FOREIGN KEY ("work_order_id") REFERENCES "work_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shoot_work_order_items" ADD CONSTRAINT "shoot_work_order_items_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shoot_work_order_items" ADD CONSTRAINT "shoot_work_order_items_agency_id_fkey" FOREIGN KEY ("agency_id") REFERENCES "agencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shoot_work_order_items" ADD CONSTRAINT "shoot_work_order_items_qa_approved_by_fkey" FOREIGN KEY ("qa_approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shoot_work_order_items" ADD CONSTRAINT "shoot_work_order_items_qa_rejected_by_fkey" FOREIGN KEY ("qa_rejected_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;


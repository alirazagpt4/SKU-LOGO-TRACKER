-- CreateEnum
CREATE TYPE "Role" AS ENUM ('admin', 'editor', 'viewer');

-- CreateEnum
CREATE TYPE "OverallStatus" AS ENUM ('not_started', 'pending', 'delayed', 'done');

-- CreateEnum
CREATE TYPE "WorkOrderCategory" AS ENUM ('social_media', 'web_shoot', 'ai_web_shoot');

-- CreateEnum
CREATE TYPE "QaStatus" AS ENUM ('pending', 'approved', 'rejected');

-- CreateTable
CREATE TABLE "agencies" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agencies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "agency_id" UUID,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "articles" (
    "id" UUID NOT NULL,
    "sku_code" TEXT NOT NULL,
    "name" TEXT,
    "vendor" TEXT,
    "date_added" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "step_1_sample_received" BOOLEAN NOT NULL DEFAULT false,
    "step_1_sample_received_at" TIMESTAMPTZ(6),
    "step_2_web_shoot_received" BOOLEAN NOT NULL DEFAULT false,
    "step_2_web_shoot_received_at" TIMESTAMPTZ(6),
    "step_3_ai_shoot_received" BOOLEAN NOT NULL DEFAULT false,
    "step_3_ai_shoot_received_at" TIMESTAMPTZ(6),
    "step_4_sample_returned" BOOLEAN NOT NULL DEFAULT false,
    "step_4_sample_returned_at" TIMESTAMPTZ(6),
    "step_5_production_received" BOOLEAN NOT NULL DEFAULT false,
    "step_5_production_received_at" TIMESTAMPTZ(6),
    "step_6_live_on_shopify" BOOLEAN NOT NULL DEFAULT false,
    "step_6_live_on_shopify_at" TIMESTAMPTZ(6),
    "overall_status" "OverallStatus" NOT NULL DEFAULT 'not_started',
    "created_by" UUID,
    "updated_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "articles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "work_orders" (
    "id" UUID NOT NULL,
    "work_order_code" TEXT NOT NULL,
    "category" "WorkOrderCategory" NOT NULL,
    "article_id" UUID NOT NULL,
    "agency_id" UUID NOT NULL,
    "qa_status" "QaStatus" NOT NULL DEFAULT 'pending',
    "qa_approved_at" TIMESTAMPTZ(6),
    "qa_approved_by" UUID,
    "created_by" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "work_orders_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "agencies_name_key" ON "agencies"("name");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_agency_id_idx" ON "users"("agency_id");

-- CreateIndex
CREATE UNIQUE INDEX "articles_sku_code_key" ON "articles"("sku_code");

-- CreateIndex
CREATE UNIQUE INDEX "work_orders_work_order_code_key" ON "work_orders"("work_order_code");

-- CreateIndex
CREATE INDEX "work_orders_article_id_idx" ON "work_orders"("article_id");

-- CreateIndex
CREATE INDEX "work_orders_agency_id_idx" ON "work_orders"("agency_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_agency_id_fkey" FOREIGN KEY ("agency_id") REFERENCES "agencies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "articles" ADD CONSTRAINT "articles_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "articles" ADD CONSTRAINT "articles_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_article_id_fkey" FOREIGN KEY ("article_id") REFERENCES "articles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_agency_id_fkey" FOREIGN KEY ("agency_id") REFERENCES "agencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_qa_approved_by_fkey" FOREIGN KEY ("qa_approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "work_orders" ADD CONSTRAINT "work_orders_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE OR REPLACE FUNCTION fn_sync_article_steps_on_qa_approval()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  v_approved_at TIMESTAMPTZ := COALESCE(NEW.qa_approved_at, NOW());
BEGIN
  IF NEW.qa_status = 'approved'::"QaStatus"
     AND (OLD.qa_status IS DISTINCT FROM 'approved'::"QaStatus") THEN

    IF NEW.category = 'web_shoot'::"WorkOrderCategory" THEN
      UPDATE "articles"
      SET "step_2_web_shoot_received" = TRUE,
          "step_2_web_shoot_received_at" = COALESCE("step_2_web_shoot_received_at", v_approved_at),
          "updated_at" = v_approved_at,
          "updated_by" = COALESCE(NEW."qa_approved_by", "updated_by")
      WHERE "id" = NEW."article_id";

    ELSIF NEW.category = 'ai_web_shoot'::"WorkOrderCategory" THEN
      UPDATE "articles"
      SET "step_3_ai_shoot_received" = TRUE,
          "step_3_ai_shoot_received_at" = COALESCE("step_3_ai_shoot_received_at", v_approved_at),
          "updated_at" = v_approved_at,
          "updated_by" = COALESCE(NEW."qa_approved_by", "updated_by")
      WHERE "id" = NEW."article_id";
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_work_orders_qa_approval_sync ON "work_orders";

CREATE TRIGGER trg_work_orders_qa_approval_sync
AFTER UPDATE OF "qa_status" ON "work_orders"
FOR EACH ROW
WHEN (NEW."qa_status" = 'approved'::"QaStatus" AND (OLD."qa_status" IS DISTINCT FROM 'approved'::"QaStatus"))
EXECUTE FUNCTION fn_sync_article_steps_on_qa_approval();
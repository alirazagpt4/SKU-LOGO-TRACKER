/*
  Warnings:

  - Added the required column `agency_id` to the `social_work_order_items` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "social_work_order_items" ADD COLUMN     "agency_id" UUID NOT NULL;

-- CreateIndex
CREATE INDEX "social_work_order_items_agency_id_idx" ON "social_work_order_items"("agency_id");

-- AddForeignKey
ALTER TABLE "social_work_order_items" ADD CONSTRAINT "social_work_order_items_agency_id_fkey" FOREIGN KEY ("agency_id") REFERENCES "agencies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

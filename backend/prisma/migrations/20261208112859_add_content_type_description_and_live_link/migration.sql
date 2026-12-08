-- AlterTable
ALTER TABLE "content_types" ADD COLUMN     "allow_live_link" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "categories" ADD COLUMN     "allowsInspiredBy" BOOLEAN NOT NULL DEFAULT false;

-- D-061: « Inspiré de » only for Inspirés and Orientaux. The seed never overwrites
-- existing categories, so existing databases get the flag here.
UPDATE "categories" SET "allowsInspiredBy" = true WHERE "slug" IN ('inspires', 'orientaux');

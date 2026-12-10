-- AlterEnum
ALTER TYPE "StockReason" ADD VALUE 'OUVERTURE_FLACON';

-- AlterTable
ALTER TABLE "stock_movements" ADD COLUMN     "quantityMl" INTEGER;

-- AlterTable
ALTER TABLE "variants" ADD COLUMN     "decantSourceId" TEXT,
ADD COLUMN     "openMl" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "reservedMl" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "variants_decantSourceId_idx" ON "variants"("decantSourceId");

-- AddForeignKey
ALTER TABLE "variants" ADD CONSTRAINT "variants_decantSourceId_fkey" FOREIGN KEY ("decantSourceId") REFERENCES "variants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- D-082: the pool can never go negative, and orders can never hold more ml than the bottle has.
ALTER TABLE "variants" ADD CONSTRAINT "variants_pool_check" CHECK ("openMl" >= 0 AND "reservedMl" >= 0 AND "reservedMl" <= "openMl");
-- A décant is not its own source.
ALTER TABLE "variants" ADD CONSTRAINT "variants_decant_not_self" CHECK ("decantSourceId" IS NULL OR "decantSourceId" <> "id");

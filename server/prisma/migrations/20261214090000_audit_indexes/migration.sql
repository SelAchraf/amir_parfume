-- Server audit 2026-12, P2: two lists that grow with time.
-- CreateIndex
CREATE INDEX "orders_status_deliveredAt_idx" ON "orders"("status", "deliveredAt");

-- CreateIndex
CREATE INDEX "stock_movements_createdAt_idx" ON "stock_movements"("createdAt");

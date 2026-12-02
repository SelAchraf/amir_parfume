-- Per-year counter for human order numbers (AP-YYYY-NNNNNN).
CREATE TABLE "order_counters" (
    "year" INTEGER NOT NULL,
    "last" INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT "order_counters_pkey" PRIMARY KEY ("year")
);

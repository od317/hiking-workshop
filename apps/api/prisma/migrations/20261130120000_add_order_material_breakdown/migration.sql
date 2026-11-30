CREATE TABLE "OrderMaterialBreakdown" (
  "id" UUID NOT NULL,
  "orderMaterialId" UUID NOT NULL,
  "color" TEXT NOT NULL,
  "size" TEXT,
  "quantity" DECIMAL(12,3) NOT NULL,
  CONSTRAINT "OrderMaterialBreakdown_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "OrderMaterialBreakdown_orderMaterialId_idx" ON "OrderMaterialBreakdown"("orderMaterialId");
ALTER TABLE "OrderMaterialBreakdown"
  ADD CONSTRAINT "OrderMaterialBreakdown_orderMaterialId_fkey"
  FOREIGN KEY ("orderMaterialId") REFERENCES "OrderMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE;
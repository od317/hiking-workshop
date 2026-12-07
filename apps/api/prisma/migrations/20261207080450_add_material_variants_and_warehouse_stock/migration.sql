-- AlterTable
ALTER TABLE "Material" ADD COLUMN     "supplier" TEXT;

-- AlterTable
ALTER TABLE "OrderMaterialBreakdown" ADD COLUMN     "materialVariantId" UUID,
ADD COLUMN     "stockUsedQty" DECIMAL(12,3);

-- AlterTable
ALTER TABLE "StockMovement" ADD COLUMN     "orderMaterialId" UUID,
ADD COLUMN     "variantId" UUID;

-- CreateTable
CREATE TABLE "MaterialVariant" (
    "id" UUID NOT NULL,
    "materialId" UUID NOT NULL,
    "color" TEXT NOT NULL,
    "unitCostMinor" INTEGER,
    "attachmentId" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "MaterialVariant_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MaterialVariant_materialId_idx" ON "MaterialVariant"("materialId");

-- CreateIndex
CREATE INDEX "OrderMaterialBreakdown_materialVariantId_idx" ON "OrderMaterialBreakdown"("materialVariantId");

-- CreateIndex
CREATE INDEX "StockMovement_variantId_idx" ON "StockMovement"("variantId");

-- CreateIndex
CREATE INDEX "StockMovement_orderMaterialId_idx" ON "StockMovement"("orderMaterialId");

-- AddForeignKey
ALTER TABLE "MaterialVariant" ADD CONSTRAINT "MaterialVariant_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialVariant" ADD CONSTRAINT "MaterialVariant_attachmentId_fkey" FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "StockMovement" ADD CONSTRAINT "StockMovement_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "MaterialVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "OrderMaterialBreakdown" ADD CONSTRAINT "OrderMaterialBreakdown_materialVariantId_fkey" FOREIGN KEY ("materialVariantId") REFERENCES "MaterialVariant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

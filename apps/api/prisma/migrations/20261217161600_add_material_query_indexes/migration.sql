CREATE INDEX "Material_deletedAt_kind_createdAt_idx"
ON "Material"("deletedAt", "kind", "createdAt");

CREATE INDEX "MaterialAdjustment_variantId_createdAt_idx"
ON "MaterialAdjustment"("variantId", "createdAt");

CREATE INDEX "MaterialAdjustment_materialId_variantId_createdAt_idx"
ON "MaterialAdjustment"("materialId", "variantId", "createdAt");

CREATE INDEX "MaterialAdjustment_materialId_createdAt_idx"
ON "MaterialAdjustment"("materialId", "createdAt");

DROP INDEX "MaterialVariant_materialId_idx";

CREATE INDEX "MaterialVariant_materialId_deletedAt_createdAt_idx"
ON "MaterialVariant"("materialId", "deletedAt", "createdAt");

CREATE INDEX "StockMovement_materialId_variantId_createdAt_idx"
ON "StockMovement"("materialId", "variantId", "createdAt");

CREATE INDEX "StockMovement_orderMaterialId_materialId_idx"
ON "StockMovement"("orderMaterialId", "materialId");

CREATE INDEX "OrderMaterial_orderId_kind_deletedAt_idx"
ON "OrderMaterial"("orderId", "kind", "deletedAt");

CREATE INDEX "OrderMaterial_orderId_deletedAt_createdAt_idx"
ON "OrderMaterial"("orderId", "deletedAt", "createdAt");

CREATE INDEX "OrderMaterial_materialId_deletedAt_idx"
ON "OrderMaterial"("materialId", "deletedAt");

CREATE INDEX "OrderMaterial_clothMaterialId_idx"
ON "OrderMaterial"("clothMaterialId");

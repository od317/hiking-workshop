-- CreateTable
CREATE TABLE "MaterialAdjustment" (
    "id" UUID NOT NULL,
    "materialId" UUID NOT NULL,
    "variantId" UUID NOT NULL,
    "rollsDelta" DECIMAL(10,3),
    "rollsDeltaLabel" TEXT,
    "rollsCountBefore" DECIMAL(10,3),
    "rollsCountAfter" DECIMAL(10,3),
    "metersBefore" DECIMAL(12,3),
    "metersAfter" DECIMAL(12,3),
    "weightBefore" DECIMAL(12,3),
    "weightAfter" DECIMAL(12,3),
    "note" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MaterialAdjustment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MaterialAdjustment_materialId_idx" ON "MaterialAdjustment"("materialId");

-- CreateIndex
CREATE INDEX "MaterialAdjustment_variantId_idx" ON "MaterialAdjustment"("variantId");

-- AddForeignKey
ALTER TABLE "MaterialAdjustment" ADD CONSTRAINT "MaterialAdjustment_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "Material"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialAdjustment" ADD CONSTRAINT "MaterialAdjustment_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "MaterialVariant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MaterialAdjustment" ADD CONSTRAINT "MaterialAdjustment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

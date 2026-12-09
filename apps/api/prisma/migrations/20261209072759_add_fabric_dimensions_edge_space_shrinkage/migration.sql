-- AlterTable
ALTER TABLE "Material" ADD COLUMN     "shrinkageLengthPct" DECIMAL(5,2),
ADD COLUMN     "shrinkageWidthPct" DECIMAL(5,2);

-- AlterTable
ALTER TABLE "MaterialVariant" ADD COLUMN     "edgeSpace" DECIMAL(10,2),
ADD COLUMN     "height" DECIMAL(10,2),
ADD COLUMN     "width" DECIMAL(10,2);

-- AlterTable
ALTER TABLE "OrderMaterialBreakdown" ADD COLUMN     "edgeSpace" DECIMAL(10,2),
ADD COLUMN     "height" DECIMAL(10,2),
ADD COLUMN     "width" DECIMAL(10,2);

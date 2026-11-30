ALTER TABLE "OrderMaterial"
  ADD COLUMN "clothMaterialId" UUID;
ALTER TABLE "OrderMaterial"
  ADD CONSTRAINT "OrderMaterial_clothMaterialId_fkey"
  FOREIGN KEY ("clothMaterialId") REFERENCES "OrderMaterial"("id") ON DELETE SET NULL ON UPDATE CASCADE;
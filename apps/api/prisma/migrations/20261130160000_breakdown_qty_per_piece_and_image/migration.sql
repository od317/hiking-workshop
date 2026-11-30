ALTER TABLE "OrderMaterialBreakdown"
  ADD COLUMN "qtyPerPiece" DECIMAL(12,3),
  ADD COLUMN "attachmentId" UUID;
ALTER TABLE "OrderMaterialBreakdown"
  ADD CONSTRAINT "OrderMaterialBreakdown_attachmentId_fkey"
  FOREIGN KEY ("attachmentId") REFERENCES "Attachment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
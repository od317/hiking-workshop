-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "repeatNote" TEXT,
ADD COLUMN     "sourceOrderId" UUID;

-- CreateIndex
CREATE INDEX "Order_sourceOrderId_idx" ON "Order"("sourceOrderId");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_sourceOrderId_fkey" FOREIGN KEY ("sourceOrderId") REFERENCES "Order"("id") ON DELETE SET NULL ON UPDATE CASCADE;

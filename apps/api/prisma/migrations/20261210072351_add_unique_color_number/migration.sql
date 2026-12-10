-- CreateEnum
CREATE TYPE "WorkshopSection" AS ENUM ('SEWING', 'BUTTONHOLES');

-- CreateEnum
CREATE TYPE "WorkshopTransferTarget" AS ENUM ('SEWING', 'BUTTONHOLES', 'NEXT_STEP');

-- AlterTable
ALTER TABLE "WorkshopBatch" ADD COLUMN     "section" "WorkshopSection" NOT NULL DEFAULT 'SEWING';

-- CreateTable
CREATE TABLE "WorkshopTransfer" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "orderLineId" UUID NOT NULL,
    "fromSection" "WorkshopSection" NOT NULL,
    "toTarget" "WorkshopTransferTarget" NOT NULL,
    "quantity" INTEGER NOT NULL,
    "note" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkshopTransfer_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkshopTransfer_orderId_idx" ON "WorkshopTransfer"("orderId");

-- CreateIndex
CREATE INDEX "WorkshopTransfer_orderLineId_idx" ON "WorkshopTransfer"("orderLineId");

-- CreateIndex
CREATE INDEX "WorkshopTransfer_orderLineId_toTarget_idx" ON "WorkshopTransfer"("orderLineId", "toTarget");

-- CreateIndex
CREATE INDEX "WorkshopBatch_orderId_section_idx" ON "WorkshopBatch"("orderId", "section");

-- AddForeignKey
ALTER TABLE "WorkshopTransfer" ADD CONSTRAINT "WorkshopTransfer_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopTransfer" ADD CONSTRAINT "WorkshopTransfer_orderLineId_fkey" FOREIGN KEY ("orderLineId") REFERENCES "OrderLine"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkshopTransfer" ADD CONSTRAINT "WorkshopTransfer_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

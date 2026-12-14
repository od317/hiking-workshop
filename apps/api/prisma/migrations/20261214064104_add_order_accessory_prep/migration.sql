-- CreateEnum
CREATE TYPE "AccessoryPrepSourcePool" AS ENUM ('NOT_SENT', 'NEEDS_FIX');

-- AlterTable
ALTER TABLE "WorkshopLedgerEntry" ADD COLUMN     "accessoryPrepBatchId" UUID;

-- CreateTable
CREATE TABLE "AccessoryPrepRecord" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "orderMaterialId" UUID NOT NULL,
    "accessoryColor" TEXT NOT NULL,
    "clothColor" TEXT NOT NULL DEFAULT '',
    "sourcePool" "AccessoryPrepSourcePool" NOT NULL DEFAULT 'NOT_SENT',
    "quantity" DECIMAL(12,3) NOT NULL,
    "processName" TEXT NOT NULL,
    "note" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessoryPrepRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessoryPrepBatch" (
    "id" UUID NOT NULL,
    "orderId" UUID NOT NULL,
    "orderMaterialId" UUID NOT NULL,
    "accessoryColor" TEXT NOT NULL,
    "clothColor" TEXT NOT NULL DEFAULT '',
    "workshopId" UUID NOT NULL,
    "processName" TEXT NOT NULL,
    "sourcePool" "AccessoryPrepSourcePool" NOT NULL DEFAULT 'NOT_SENT',
    "sentQty" DECIMAL(12,3) NOT NULL,
    "ratePerPieceMinor" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AccessoryPrepBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AccessoryPrepReceipt" (
    "id" UUID NOT NULL,
    "batchId" UUID NOT NULL,
    "readyQty" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "needsFixQty" DECIMAL(12,3) NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AccessoryPrepReceipt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AccessoryPrepRecord_orderId_idx" ON "AccessoryPrepRecord"("orderId");

-- CreateIndex
CREATE INDEX "AccessoryPrepRecord_orderMaterialId_idx" ON "AccessoryPrepRecord"("orderMaterialId");

-- CreateIndex
CREATE INDEX "AccessoryPrepBatch_orderId_idx" ON "AccessoryPrepBatch"("orderId");

-- CreateIndex
CREATE INDEX "AccessoryPrepBatch_orderMaterialId_idx" ON "AccessoryPrepBatch"("orderMaterialId");

-- CreateIndex
CREATE INDEX "AccessoryPrepBatch_workshopId_idx" ON "AccessoryPrepBatch"("workshopId");

-- CreateIndex
CREATE INDEX "AccessoryPrepReceipt_batchId_idx" ON "AccessoryPrepReceipt"("batchId");

-- AddForeignKey
ALTER TABLE "WorkshopLedgerEntry" ADD CONSTRAINT "WorkshopLedgerEntry_accessoryPrepBatchId_fkey" FOREIGN KEY ("accessoryPrepBatchId") REFERENCES "AccessoryPrepBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessoryPrepRecord" ADD CONSTRAINT "AccessoryPrepRecord_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessoryPrepRecord" ADD CONSTRAINT "AccessoryPrepRecord_orderMaterialId_fkey" FOREIGN KEY ("orderMaterialId") REFERENCES "OrderMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessoryPrepRecord" ADD CONSTRAINT "AccessoryPrepRecord_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessoryPrepBatch" ADD CONSTRAINT "AccessoryPrepBatch_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "Order"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessoryPrepBatch" ADD CONSTRAINT "AccessoryPrepBatch_orderMaterialId_fkey" FOREIGN KEY ("orderMaterialId") REFERENCES "OrderMaterial"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessoryPrepBatch" ADD CONSTRAINT "AccessoryPrepBatch_workshopId_fkey" FOREIGN KEY ("workshopId") REFERENCES "Workshop"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessoryPrepBatch" ADD CONSTRAINT "AccessoryPrepBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessoryPrepReceipt" ADD CONSTRAINT "AccessoryPrepReceipt_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "AccessoryPrepBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AccessoryPrepReceipt" ADD CONSTRAINT "AccessoryPrepReceipt_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

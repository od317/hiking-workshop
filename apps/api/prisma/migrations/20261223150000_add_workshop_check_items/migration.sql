CREATE TABLE "OrderLineCheckItem" (
    "id" UUID NOT NULL,
    "orderLineId" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "OrderLineCheckItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "WorkshopReceiptCheckResult" (
    "id" UUID NOT NULL,
    "receiptId" UUID NOT NULL,
    "checkItemId" UUID,
    "itemName" TEXT NOT NULL,
    "passedAll" BOOLEAN NOT NULL DEFAULT true,
    "needsFixQty" INTEGER NOT NULL DEFAULT 0,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "WorkshopReceiptCheckResult_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "OrderLineCheckItem_orderLineId_name_key" ON "OrderLineCheckItem"("orderLineId", "name");
CREATE INDEX "OrderLineCheckItem_orderLineId_sortOrder_idx" ON "OrderLineCheckItem"("orderLineId", "sortOrder");
CREATE INDEX "WorkshopReceiptCheckResult_receiptId_idx" ON "WorkshopReceiptCheckResult"("receiptId");
CREATE INDEX "WorkshopReceiptCheckResult_checkItemId_idx" ON "WorkshopReceiptCheckResult"("checkItemId");

ALTER TABLE "OrderLineCheckItem" ADD CONSTRAINT "OrderLineCheckItem_orderLineId_fkey"
    FOREIGN KEY ("orderLineId") REFERENCES "OrderLine"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "OrderLineCheckItem" ADD CONSTRAINT "OrderLineCheckItem_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "WorkshopReceiptCheckResult" ADD CONSTRAINT "WorkshopReceiptCheckResult_receiptId_fkey"
    FOREIGN KEY ("receiptId") REFERENCES "WorkshopBatchReceipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WorkshopReceiptCheckResult" ADD CONSTRAINT "WorkshopReceiptCheckResult_checkItemId_fkey"
    FOREIGN KEY ("checkItemId") REFERENCES "OrderLineCheckItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

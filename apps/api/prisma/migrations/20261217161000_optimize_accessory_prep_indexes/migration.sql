CREATE INDEX "AccessoryPrepRecord_orderId_createdAt_idx"
ON "AccessoryPrepRecord"("orderId", "createdAt");

CREATE INDEX "AccessoryPrepRecord_orderId_orderMaterialId_sourcePool_idx"
ON "AccessoryPrepRecord"("orderId", "orderMaterialId", "sourcePool");

DROP INDEX "AccessoryPrepRecord_orderId_idx";

CREATE INDEX "AccessoryPrepBatch_orderId_createdAt_idx"
ON "AccessoryPrepBatch"("orderId", "createdAt");

CREATE INDEX "AccessoryPrepBatch_orderId_orderMaterialId_sourcePool_idx"
ON "AccessoryPrepBatch"("orderId", "orderMaterialId", "sourcePool");

DROP INDEX "AccessoryPrepBatch_orderId_idx";

CREATE INDEX "AccessoryPrepReceipt_batchId_createdAt_idx"
ON "AccessoryPrepReceipt"("batchId", "createdAt");

DROP INDEX "AccessoryPrepReceipt_batchId_idx";

CREATE INDEX "WorkshopLedgerEntry_accessoryPrepBatchId_idx"
ON "WorkshopLedgerEntry"("accessoryPrepBatchId");

CREATE TYPE "RecordSource" AS ENUM ('MANUAL', 'AUTO_BACKFILL');

ALTER TABLE "CuttingRecord"
  ADD COLUMN "source" "RecordSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "backfillGroupId" UUID;

ALTER TABLE "WorkshopBatch"
  ADD COLUMN "source" "RecordSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "backfillGroupId" UUID;

ALTER TABLE "WorkshopBatchReceipt"
  ADD COLUMN "source" "RecordSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "backfillGroupId" UUID;

ALTER TABLE "WorkshopTransfer"
  ADD COLUMN "source" "RecordSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "backfillGroupId" UUID;

ALTER TABLE "FinishingRecord"
  ADD COLUMN "source" "RecordSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "backfillGroupId" UUID;

ALTER TABLE "PackagingRecord"
  ADD COLUMN "source" "RecordSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "backfillGroupId" UUID;

ALTER TABLE "AccessoryFittingRecord"
  ADD COLUMN "source" "RecordSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "backfillGroupId" UUID;

ALTER TABLE "QualityCheck"
  ADD COLUMN "source" "RecordSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "backfillGroupId" UUID;

ALTER TABLE "Delivery"
  ADD COLUMN "source" "RecordSource" NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "backfillGroupId" UUID;

CREATE INDEX "CuttingRecord_backfillGroupId_idx" ON "CuttingRecord"("backfillGroupId");
CREATE INDEX "WorkshopBatch_backfillGroupId_idx" ON "WorkshopBatch"("backfillGroupId");
CREATE INDEX "WorkshopBatchReceipt_backfillGroupId_idx" ON "WorkshopBatchReceipt"("backfillGroupId");
CREATE INDEX "WorkshopTransfer_backfillGroupId_idx" ON "WorkshopTransfer"("backfillGroupId");
CREATE INDEX "FinishingRecord_backfillGroupId_idx" ON "FinishingRecord"("backfillGroupId");
CREATE INDEX "PackagingRecord_backfillGroupId_idx" ON "PackagingRecord"("backfillGroupId");
CREATE INDEX "AccessoryFittingRecord_backfillGroupId_idx" ON "AccessoryFittingRecord"("backfillGroupId");
CREATE INDEX "QualityCheck_backfillGroupId_idx" ON "QualityCheck"("backfillGroupId");
CREATE INDEX "Delivery_backfillGroupId_idx" ON "Delivery"("backfillGroupId");

-- Keep the existing table/data; only the Prisma model name changes (@@map("FinishingRecord")).

-- ── 1. Create the new table if it doesn't exist yet ─────────────────────
CREATE TABLE IF NOT EXISTS "AccessoryFittingRecord" (
    "id" UUID NOT NULL,
    "orderLineId" UUID NOT NULL,
    "quantity" INTEGER NOT NULL,
    "note" TEXT,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AccessoryFittingRecord_pkey" PRIMARY KEY ("id")
);

-- ── 2. Create the index if it doesn't exist yet ─────────────────────────
CREATE INDEX IF NOT EXISTS "AccessoryFittingRecord_orderLineId_idx"
  ON "AccessoryFittingRecord"("orderLineId");

-- ── 3. Add foreign keys only if they aren't already present ─────────────
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'AccessoryFittingRecord_orderLineId_fkey'
  ) THEN
    ALTER TABLE "AccessoryFittingRecord"
      ADD CONSTRAINT "AccessoryFittingRecord_orderLineId_fkey"
      FOREIGN KEY ("orderLineId") REFERENCES "OrderLine"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'AccessoryFittingRecord_createdById_fkey'
  ) THEN
    ALTER TABLE "AccessoryFittingRecord"
      ADD CONSTRAINT "AccessoryFittingRecord_createdById_fkey"
      FOREIGN KEY ("createdById") REFERENCES "User"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END
$$;

-- ── 4. Backfill the new step for existing orders, right after IRONING. ──
-- Marked SKIPPED so orders already in progress are not blocked at the final check;
-- reactivate it from the app if an old order needs it.
--
-- We only shift rows in orders that don't yet have an ACCESSORY_FITTING row,
-- so re-running the migration on an already-migrated database is a no-op.

UPDATE "OrderStep" s
SET "sortOrder" = s."sortOrder" + 1
FROM "OrderStep" i
WHERE i."orderId" = s."orderId"
  AND i."type" = 'IRONING'
  AND s."sortOrder" > i."sortOrder"
  -- Skip orders where ACCESSORY_FITTING was already inserted on a prior run
  AND NOT EXISTS (
    SELECT 1 FROM "OrderStep" af
    WHERE af."orderId" = i."orderId"
      AND af."type" = 'ACCESSORY_FITTING'
  );

INSERT INTO "OrderStep" ("id","orderId","type","status","sortOrder","updatedAt","version")
SELECT gen_random_uuid(), i."orderId", 'ACCESSORY_FITTING', 'SKIPPED', i."sortOrder" + 1, NOW(), 1
FROM "OrderStep" i
WHERE i."type" = 'IRONING'
ON CONFLICT ("orderId","type") DO NOTHING;
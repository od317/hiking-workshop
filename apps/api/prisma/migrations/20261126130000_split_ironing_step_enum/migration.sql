-- FINISHING becomes IRONING; add ACCESSORY_FITTING.
-- Renaming keeps existing OrderStep rows and Hold.stage values intact.
ALTER TYPE "OrderStepType" RENAME VALUE 'FINISHING' TO 'IRONING';
ALTER TYPE "OrderStepType" ADD VALUE 'ACCESSORY_FITTING';
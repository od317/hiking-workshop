-- FINISHING (كوي + إكسسوار) becomes IRONING (كوي); add ACCESSORY_FITTING (تركيب إكسسوارات).
-- Renaming keeps existing OrderStep rows and Hold.stage values intact.
ALTER TYPE "OrderStepType" RENAME VALUE 'FINISHING' TO 'IRONING';
ALTER TYPE "OrderStepType" ADD VALUE 'ACCESSORY_FITTING';

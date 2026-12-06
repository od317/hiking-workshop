-- FINISHING becomes IRONING (if needed); add ACCESSORY_FITTING safely.
DO $$
DECLARE
  has_finishing boolean;
  has_ironing boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'OrderStepType' AND e.enumlabel = 'FINISHING'
  ) INTO has_finishing;

  SELECT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'OrderStepType' AND e.enumlabel = 'IRONING'
  ) INTO has_ironing;

  IF has_finishing AND NOT has_ironing THEN
    EXECUTE 'ALTER TYPE "OrderStepType" RENAME VALUE ''FINISHING'' TO ''IRONING''';
  ELSIF NOT has_ironing THEN
    EXECUTE 'ALTER TYPE "OrderStepType" ADD VALUE ''IRONING''';
  END IF;
END
$$;

-- Add ACCESSORY_FITTING if it does not already exist
ALTER TYPE "OrderStepType" ADD VALUE IF NOT EXISTS 'ACCESSORY_FITTING';
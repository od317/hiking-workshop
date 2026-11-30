INSERT INTO "OrderMaterialBreakdown" (
  "id",
  "orderMaterialId",
  "color",
  "size",
  "clothColor",
  "qtyPerPiece",
  "quantity",
  "attachmentId"
)
SELECT
  gen_random_uuid(),
  om."id",
  COALESCE(NULLIF(TRIM(om."customColor"), ''), NULLIF(TRIM(m."color"), ''), 'افتراضي'),
  'افتراضي',
  NULL,
  NULL,
  om."quantity",
  om."customAttachmentId"
FROM "OrderMaterial" om
LEFT JOIN "Material" m ON m."id" = om."materialId"
WHERE om."kind" = 'FABRIC'
  AND om."deletedAt" IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM "OrderMaterialBreakdown" b
    WHERE b."orderMaterialId" = om."id"
  );
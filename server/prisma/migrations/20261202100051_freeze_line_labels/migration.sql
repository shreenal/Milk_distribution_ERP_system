-- OD-10.4 / PD-81: what an order line is, as it was called when the line was created.
--
-- Safe on a database that already holds data: both columns are added nullable, existing lines are
-- backfilled from the catalog as it is at migration time, and only then is NOT NULL applied.
-- The label format matches describeProduct() in the application:
--   brand, product group, product type, packaging type, size+unit (null names skipped, single spaces).
-- The packaging size is a NUMERIC, so its trailing zeros are trimmed ("1.50" -> "1.5", "1.00" -> "1")
-- to read the same as the application's Decimal.toString().

-- AlterTable
ALTER TABLE "order_sheet_items"
  ADD COLUMN IF NOT EXISTS "order_unit_name" TEXT,
  ADD COLUMN IF NOT EXISTS "product_label" TEXT;

-- Backfill: order unit name (product -> product_order_unit -> master_order_unit_type)
UPDATE "order_sheet_items" AS i
SET "order_unit_name" = t."name"
FROM "master_product" AS p
JOIN "product_order_unit" AS u ON u."id" = p."product_order_unit_id"
JOIN "master_order_unit_type" AS t ON t."id" = u."order_unit_type_id"
WHERE p."id" = i."product_id"
  AND i."order_unit_name" IS NULL;

-- Backfill: product label
UPDATE "order_sheet_items" AS i
SET "product_label" = concat_ws(
  ' ',
  b."name",
  g."name",
  ty."name",
  pk."name",
  CASE
    WHEN strpos(p."packaging_size"::text, '.') > 0
      THEN rtrim(rtrim(p."packaging_size"::text, '0'), '.')
    ELSE p."packaging_size"::text
  END || p."packaging_unit"
)
FROM "master_product" AS p
LEFT JOIN "master_brand" AS b ON b."id" = p."brand_id"
LEFT JOIN "master_product_group" AS g ON g."id" = p."product_group_id"
LEFT JOIN "master_product_type" AS ty ON ty."id" = p."product_type_id"
LEFT JOIN "master_packaging_type" AS pk ON pk."id" = p."packaging_type_id"
WHERE p."id" = i."product_id"
  AND i."product_label" IS NULL;

-- Guard: abort with a readable message instead of a bare 23502.
DO $$
DECLARE
  missing_label bigint;
  missing_unit bigint;
BEGIN
  SELECT count(*) INTO missing_label FROM "order_sheet_items" WHERE "product_label" IS NULL;
  SELECT count(*) INTO missing_unit  FROM "order_sheet_items" WHERE "order_unit_name" IS NULL;

  IF missing_label > 0 OR missing_unit > 0 THEN
    RAISE EXCEPTION
      'order_sheet_items labels: % line(s) without product_label, % without order_unit_name. Their product or order unit is missing; repair those lines, then re-run this migration.',
      missing_label, missing_unit;
  END IF;
END $$;

ALTER TABLE "order_sheet_items"
  ALTER COLUMN "order_unit_name" SET NOT NULL,
  ALTER COLUMN "product_label" SET NOT NULL;

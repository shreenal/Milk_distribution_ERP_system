-- OD-10.1: the supplier of an order line is frozen when the line is created.
--
-- Safe on a database that already holds data: the column is added nullable, existing lines are
-- backfilled from their own frozen product link, and only then is NOT NULL applied. A line's supplier
-- IS its link's distributor (OD-8.9 freezes the link's distributor and product), so the backfill is exact.
-- Every statement is guarded, so a partially applied run can be replayed.

-- AlterTable
ALTER TABLE "order_sheet_items" ADD COLUMN IF NOT EXISTS "supplier_distributor_id" INTEGER;

-- Backfill
UPDATE "order_sheet_items" AS i
SET "supplier_distributor_id" = l."distributor_id"
FROM "master_product_link" AS l
WHERE l."id" = i."product_link_id"
  AND i."supplier_distributor_id" IS NULL;

-- Guard: abort with a readable message instead of a bare 23502.
DO $$
DECLARE
  missing bigint;
BEGIN
  SELECT count(*) INTO missing
  FROM "order_sheet_items"
  WHERE "supplier_distributor_id" IS NULL;

  IF missing > 0 THEN
    RAISE EXCEPTION
      'order_sheet_items.supplier_distributor_id: % line(s) could not be backfilled because their product_link_id has no master_product_link row. Repair those lines, then re-run this migration.',
      missing;
  END IF;
END $$;

ALTER TABLE "order_sheet_items" ALTER COLUMN "supplier_distributor_id" SET NOT NULL;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "order_sheet_items_supplier_distributor_id_idx" ON "order_sheet_items"("supplier_distributor_id");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_sheet_items_supplier_distributor_id_fkey'
  ) THEN
    ALTER TABLE "order_sheet_items"
      ADD CONSTRAINT "order_sheet_items_supplier_distributor_id_fkey"
      FOREIGN KEY ("supplier_distributor_id") REFERENCES "master_distributor"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

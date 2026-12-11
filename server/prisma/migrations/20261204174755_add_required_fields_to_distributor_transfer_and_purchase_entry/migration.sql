-- OD-10.1 (owner distributor frozen at line creation) and PD-81 (frozen purchase product label).
--
-- Safe on a database that already holds data: both required columns are backfilled before NOT NULL is
-- applied. Every statement is guarded, so a partially applied run can be replayed.

-- AlterEnum
ALTER TYPE "PaperAuditAction" ADD VALUE IF NOT EXISTS 'PURCHASE_TRAYS_REEVALUATED';

-- DropForeignKey
ALTER TABLE "order_sheet_items" DROP CONSTRAINT IF EXISTS "order_sheet_items_owner_distributor_id_fkey";

-- AlterTable
ALTER TABLE "distributor_transfer" ADD COLUMN IF NOT EXISTS "product_label" TEXT;

-- Backfill: a line's owner distributor is its client's owner at creation. For legacy rows the client's
-- owner is the only value recorded anywhere; it is exact unless the client changed owner afterwards.
UPDATE "order_sheet_items" AS i
SET "owner_distributor_id" = c."owner_distributor_id"
FROM "master_client" AS c
WHERE c."id" = i."client_id"
  AND i."owner_distributor_id" IS NULL;

-- Backfill: purchase label from the catalog names at migration time, same format as describeProduct().
UPDATE "purchase_entry" AS pe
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
WHERE p."id" = pe."product_id"
  AND pe."product_label" IS NULL;

-- Guard: abort with a readable message instead of a bare 23502.
DO $$
DECLARE
  bad_owner bigint;
  bad_label bigint;
BEGIN
  SELECT count(*) INTO bad_owner FROM "order_sheet_items" WHERE "owner_distributor_id" IS NULL;
  SELECT count(*) INTO bad_label FROM "purchase_entry"     WHERE "product_label"       IS NULL;

  IF bad_owner > 0 OR bad_label > 0 THEN
    RAISE EXCEPTION
      'required fields: % order line(s) without owner_distributor_id, % purchase entr(y/ies) without product_label. Repair those rows, then re-run this migration.',
      bad_owner, bad_label;
  END IF;
END $$;

-- AlterTable
ALTER TABLE "order_sheet_items" ALTER COLUMN "owner_distributor_id" SET NOT NULL;
ALTER TABLE "purchase_entry"   ALTER COLUMN "product_label"       SET NOT NULL;

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'order_sheet_items_owner_distributor_id_fkey'
  ) THEN
    ALTER TABLE "order_sheet_items"
      ADD CONSTRAINT "order_sheet_items_owner_distributor_id_fkey"
      FOREIGN KEY ("owner_distributor_id") REFERENCES "master_distributor"("id")
      ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

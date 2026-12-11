-- HI-1 / HI-2: route name snapshot on the sheet, and RESTRICT foreign keys on historical data.
--
-- Safe on a database that already holds data: group_name is added nullable, backfilled from the group's
-- name, and only then set NOT NULL (this is the failing step the original file had). Every statement is
-- guarded, so a partially applied run can be replayed.

-- DropForeignKey
ALTER TABLE "master_product" DROP CONSTRAINT IF EXISTS "master_product_packaging_type_id_fkey";
ALTER TABLE "master_product" DROP CONSTRAINT IF EXISTS "master_product_product_type_id_fkey";
ALTER TABLE "order_sheet_items" DROP CONSTRAINT IF EXISTS "order_sheet_items_tray_type_id_fkey";
ALTER TABLE "paper_audit_log" DROP CONSTRAINT IF EXISTS "paper_audit_log_user_id_fkey";
ALTER TABLE "product_tray_rule" DROP CONSTRAINT IF EXISTS "product_tray_rule_brand_id_fkey";
ALTER TABLE "product_tray_rule" DROP CONSTRAINT IF EXISTS "product_tray_rule_packaging_type_id_fkey";
ALTER TABLE "product_tray_rule" DROP CONSTRAINT IF EXISTS "product_tray_rule_product_group_id_fkey";
ALTER TABLE "product_tray_rule" DROP CONSTRAINT IF EXISTS "product_tray_rule_product_type_id_fkey";
ALTER TABLE "purchase_entry" DROP CONSTRAINT IF EXISTS "purchase_entry_tray_type_id_fkey";
ALTER TABLE "purchase_paper" DROP CONSTRAINT IF EXISTS "purchase_paper_signed_off_by_fkey";

-- AlterTable
ALTER TABLE "order_sheet" ADD COLUMN IF NOT EXISTS "group_name" TEXT;

-- Backfill (HI-1): sheets generated before this version carry the group's name at migration time.
UPDATE "order_sheet" AS s
SET "group_name" = g."name"
FROM "master_group" AS g
WHERE g."id" = s."group_id"
  AND s."group_name" IS NULL;

-- Guard: abort with a readable message instead of a bare 23502.
DO $$
DECLARE
  missing bigint;
BEGIN
  SELECT count(*) INTO missing FROM "order_sheet" WHERE "group_name" IS NULL;

  IF missing > 0 THEN
    RAISE EXCEPTION
      'order_sheet.group_name: % sheet(s) could not be backfilled from master_group (their group_id has no master_group row). Repair those sheets, then re-run this migration.',
      missing;
  END IF;
END $$;

ALTER TABLE "order_sheet" ALTER COLUMN "group_name" SET NOT NULL;

-- AddForeignKey
DO $$
DECLARE
  fk record;
BEGIN
  FOR fk IN SELECT * FROM (VALUES
    ('product_tray_rule', 'product_tray_rule_brand_id_fkey',              'brand_id',              'master_brand',          'id'),
    ('product_tray_rule', 'product_tray_rule_packaging_type_id_fkey',     'packaging_type_id',     'master_packaging_type', 'id'),
    ('product_tray_rule', 'product_tray_rule_product_group_id_fkey',      'product_group_id',      'master_product_group',  'id'),
    ('product_tray_rule', 'product_tray_rule_product_type_id_fkey',       'product_type_id',       'master_product_type',   'id'),
    ('master_product',    'master_product_packaging_type_id_fkey',        'packaging_type_id',     'master_packaging_type', 'id'),
    ('master_product',    'master_product_product_type_id_fkey',          'product_type_id',       'master_product_type',   'id'),
    ('order_sheet_items', 'order_sheet_items_tray_type_id_fkey',          'tray_type_id',          'master_tray_type',      'id'),
    ('purchase_paper',    'purchase_paper_signed_off_by_fkey',            'signed_off_by',         'users',                 'id'),
    ('purchase_entry',    'purchase_entry_tray_type_id_fkey',             'tray_type_id',          'master_tray_type',      'id'),
    ('paper_audit_log',   'paper_audit_log_user_id_fkey',                 'user_id',               'users',                 'id')
  ) AS t(tbl, conname, col, reftbl, refcol)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = fk.conname) THEN
      EXECUTE format(
        'ALTER TABLE %I ADD CONSTRAINT %I FOREIGN KEY (%I) REFERENCES %I(%I) ON DELETE RESTRICT ON UPDATE CASCADE',
        fk.tbl, fk.conname, fk.col, fk.reftbl, fk.refcol
      );
    END IF;
  END LOOP;
END $$;

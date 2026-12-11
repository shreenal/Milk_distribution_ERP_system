/*
  Warnings:

  - You are about to drop the column `is_gst_inclusive` on the `master_product` table. All the data in the column will be lost.
  - You are about to drop the column `final_gst_inclusive` on the `order_sheet_items` table. All the data in the column will be lost.
  - Added the required column `purchase_gst_amount` to the `purchase_entry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `purchase_gst_percentage` to the `purchase_entry` table without a default value. This is not possible if the table is not empty.
  - Added the required column `purchase_taxable_amount` to the `purchase_entry` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "master_product" DROP COLUMN "is_gst_inclusive";

-- AlterTable
ALTER TABLE "order_sheet_items" DROP COLUMN "final_gst_inclusive";

-- AlterTable
ALTER TABLE "purchase_entry" ADD COLUMN     "purchase_gst_amount" DECIMAL(12,2) NOT NULL,
ADD COLUMN     "purchase_gst_percentage" DECIMAL(5,2) NOT NULL,
ADD COLUMN     "purchase_taxable_amount" DECIMAL(12,2) NOT NULL;

-- Append to the migration that `npx prisma migrate dev --create-only --name basic_rate_gst`
-- generates for the schema change (PG-12 / HI-7e). Same style as the H-1 migration:
-- NOT VALID = enforced on every new write; the database is empty, so VALIDATE is instant.
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT * FROM (VALUES
    ('purchase_entry',    'chk_pe_gst',  'purchase_gst_percentage >= 0 AND purchase_taxable_amount >= 0 AND purchase_gst_amount >= 0 AND purchase_amount = purchase_taxable_amount + purchase_gst_amount'),
    ('order_sheet_items', 'chk_osi_bill','final_bill_amount IS NULL OR (final_taxable_amount IS NOT NULL AND final_gst_amount IS NOT NULL AND final_bill_amount = final_taxable_amount + final_gst_amount)'),
    ('master_product',    'chk_mp_gst',  'gst_percentage >= 0 AND gst_percentage <= 100')
  ) AS t(tbl, name, expr)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = c.name) THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%s) NOT VALID', c.tbl, c.name, c.expr);
    END IF;
  END LOOP;
END $$;

ALTER TABLE purchase_entry    VALIDATE CONSTRAINT chk_pe_gst;
ALTER TABLE order_sheet_items VALIDATE CONSTRAINT chk_osi_bill;
ALTER TABLE master_product    VALIDATE CONSTRAINT chk_mp_gst;

-- Product master gets a human name and an optional HSN code (PRODUCT_MASTER_AUDIT.md, Option A).
-- `code` stays the internal auto handle, so reports (`productCode`) and validation
-- messages keep their meaning.
--
-- name: required, unique per brand, case-insensitive (compared with lower(name), like
--       every other master name).
-- hsn_code: optional, digits only, 4 / 6 or 8 long, NOT unique. A tax classification is
--       shared by many products, so it cannot be an identity. It is not frozen on old
--       order or purchase lines; a future invoice copies it onto the line at billing time.

ALTER TABLE "master_product" ADD COLUMN "name" TEXT;
ALTER TABLE "master_product" ADD COLUMN "hsn_code" TEXT;

-- Backfill only needed for a non-empty database. It derives the same label
-- describeProduct() used before the name column existed (brand, group, type,
-- packaging type, size + unit), so no product loses its display label.
UPDATE "master_product" p
SET "name" = btrim(regexp_replace(concat_ws(' ',
  (SELECT "name" FROM "master_brand" WHERE "id" = p."brand_id"),
  (SELECT "name" FROM "master_product_group" WHERE "id" = p."product_group_id"),
  (SELECT "name" FROM "master_product_type" WHERE "id" = p."product_type_id"),
  (SELECT "name" FROM "master_packaging_type" WHERE "id" = p."packaging_type_id"),
  p."packaging_size"::text || p."packaging_unit"
), '\s+', ' ', 'g'))
WHERE p."name" IS NULL;

-- A product with no brand or group cannot produce a label. Abort loudly instead of
-- writing an empty name.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM "master_product" WHERE "name" IS NULL OR btrim("name") = '') THEN
    RAISE EXCEPTION 'master_product.name backfill left empty names: fix those rows before rerunning';
  END IF;
END $$;

ALTER TABLE "master_product" ALTER COLUMN "name" SET NOT NULL;

-- Duplicates abort here. Run the == 2d section of prisma/verify-db-integrity.sql first
-- on a copy of a non-empty database to find the offending rows.
CREATE UNIQUE INDEX "master_product_brand_id_name_key" ON "master_product" ("brand_id", "name");
CREATE UNIQUE INDEX IF NOT EXISTS "master_product_brand_name_ci_key" ON "master_product" ("brand_id", lower("name"));

-- Enforced for every new write; NOT VALID like the other guarded CHECK constraints
-- (20261206143446_integrity_hardening_raw), so a non-empty database is not blocked.
ALTER TABLE "master_product"
  ADD CONSTRAINT "chk_mp_hsn_code"
  CHECK ("hsn_code" IS NULL OR "hsn_code" ~ '^[0-9]{4}([0-9]{2}){0,2}$')
  NOT VALID;

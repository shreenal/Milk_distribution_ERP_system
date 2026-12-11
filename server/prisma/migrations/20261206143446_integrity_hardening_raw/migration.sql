-- H-1: objects Prisma cannot model. IF NOT EXISTS / guarded, so safe on a DB that already has them.

-- 1. Nullable-unique identity of a product (OD-3.7: milk products have NULL type/packaging). Needs PostgreSQL 15+.
CREATE UNIQUE INDEX IF NOT EXISTS master_product_identity_nulls_equal_key
  ON master_product (brand_id, product_group_id, product_type_id, packaging_type_id, packaging_size, packaging_unit)
  NULLS NOT DISTINCT;

-- 2. CHECK constraints. NOT VALID: enforced for every new write, existing rows are validated later
--    (see verify script). Names are fixed so isCheckViolation (23514) maps them.
DO $$
DECLARE c record;
BEGIN
  FOR c IN SELECT * FROM (VALUES
    ('client_tray_transaction','chk_ctt_closing',  'closing_balance = opening_balance + trays_taken - COALESCE(trays_returned, 0)'),
    ('client_tray_transaction','chk_ctt_nonneg',   'trays_taken >= 0 AND COALESCE(trays_returned, 0) >= 0'),
    ('dairy_tray_transaction', 'chk_dtt_closing',  'closing_balance = opening_balance + trays_taken - COALESCE(trays_returned, 0)'),
    ('dairy_tray_transaction', 'chk_dtt_nonneg',   'trays_taken >= 0 AND COALESCE(trays_returned, 0) >= 0'),
    ('order_sheet_items',      'chk_osi_qty',      'COALESCE(ordered_qty, 0) >= 0 AND COALESCE(delivered_qty, 0) >= 0'),
    ('order_sheet_items',      'chk_osi_pricing',  'pricing_quantity > 0 AND units_per_order_unit > 0'),
    ('purchase_entry',         'chk_pe_amounts',   'purchased_qty >= 0 AND purchase_rate >= 0 AND purchase_amount >= 0 AND pricing_quantity > 0'),
    ('vehicle_allocation',     'chk_va_qty',       'allocated_qty > 0'),
    ('distributor_product_rate','chk_dpr_range',   'effective_to IS NULL OR effective_to >= effective_from'),
    ('master_client_rate_product','chk_mcrp_range','effective_to IS NULL OR effective_to >= effective_from'),
    ('client_collection',      'chk_cc_nonneg',    'cash_collection >= 0 AND office_cash_collection >= 0 AND cheque_collection >= 0 AND online_collection >= 0 AND bank_deposit >= 0'),
    ('order_paper',            'chk_op_dates',     'sale_date = order_date + 1')
  ) AS t(tbl, name, expr)
  LOOP
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = c.name) THEN
      EXECUTE format('ALTER TABLE %I ADD CONSTRAINT %I CHECK (%s) NOT VALID', c.tbl, c.name, c.expr);
    END IF;
  END LOOP;
END $$;

-- 3. L-3: names are compared case-insensitively in the services; make the database agree.
--    Run the duplicate pre-check in prisma/verify-db-integrity.sql FIRST; this aborts on duplicates.
CREATE UNIQUE INDEX IF NOT EXISTS master_group_name_ci_key           ON master_group (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_bank_name_ci_key            ON master_bank (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_expense_type_name_ci_key    ON master_expense_type (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_employee_name_ci_key        ON master_employee (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_driver_name_ci_key          ON master_driver (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_distributor_name_ci_key     ON master_distributor (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_brand_name_ci_key           ON master_brand (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_dairy_name_ci_key           ON master_dairy (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_order_unit_type_name_ci_key ON master_order_unit_type (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_packaging_type_name_ci_key  ON master_packaging_type (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_product_group_name_ci_key   ON master_product_group (lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_vehicle_number_ci_key       ON master_vehicle (lower(vehicle_number));
CREATE UNIQUE INDEX IF NOT EXISTS master_product_type_brand_name_ci_key ON master_product_type (brand_id, lower(name));
CREATE UNIQUE INDEX IF NOT EXISTS master_tray_type_brand_color_ci_key   ON master_tray_type (brand_id, lower(color));
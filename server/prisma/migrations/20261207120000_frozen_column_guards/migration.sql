-- HI-7c: the database rejects an UPDATE of a frozen column of an order line or a purchase entry.
--
-- Frozen order line columns (OD-10.1, OD-10.4): product link, supplier, tray type, units per order unit,
-- pricing quantity, pricing unit, owner distributor, fallback flag, product label, order unit name.
-- Frozen purchase entry columns (PD-20, PD-21, PD-23, PD-79, PD-81): product, product link, distributor,
-- units per order unit, pricing quantity, pricing unit, product label.
-- Deliberately still editable on a purchase entry (PD-23, PD-34): tray type, rate, gatepass date,
-- quantity and amount.
--
-- A write to the same value is not a change and is allowed, so an upsert whose SET list repeats a frozen
-- column keeps working. A deliberate maintenance update opts out for its transaction:
--   SET LOCAL app.allow_frozen_update = 'on';
-- The failure is SQLSTATE 23514 (check_violation), which isCheckViolation() maps to HTTP 409 (HI-6).

CREATE OR REPLACE FUNCTION assert_frozen_columns_unchanged() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  col text;
BEGIN
  IF current_setting('app.allow_frozen_update', true) = 'on' THEN
    RETURN NEW;
  END IF;

  FOREACH col IN ARRAY TG_ARGV LOOP
    IF (to_jsonb(NEW) ->> col) IS DISTINCT FROM (to_jsonb(OLD) ->> col) THEN
      RAISE EXCEPTION
        'Column %.% is frozen and cannot be changed. Use SET LOCAL app.allow_frozen_update = ''on'' for a deliberate maintenance update.',
        TG_TABLE_NAME, col
        USING ERRCODE = '23514',
              HINT = 'See HI-7c in HISTORICAL_INTEGRITY_BUSINESS_DECISION.md.';
    END IF;
  END LOOP;

  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS trg_order_sheet_items_frozen ON "order_sheet_items";
CREATE TRIGGER trg_order_sheet_items_frozen
  BEFORE UPDATE ON "order_sheet_items"
  FOR EACH ROW
  EXECUTE FUNCTION assert_frozen_columns_unchanged(
    'product_link_id',
    'supplier_distributor_id',
    'tray_type_id',
    'units_per_order_unit',
    'pricing_quantity',
    'pricing_unit',
    'owner_distributor_id',
    'resolved_via_fallback',
    'product_label',
    'order_unit_name'
  );

DROP TRIGGER IF EXISTS trg_purchase_entry_frozen ON "purchase_entry";
CREATE TRIGGER trg_purchase_entry_frozen
  BEFORE UPDATE ON "purchase_entry"
  FOR EACH ROW
  EXECUTE FUNCTION assert_frozen_columns_unchanged(
    'product_id',
    'product_link_id',
    'distributor_id',
    'units_per_order_unit',
    'pricing_quantity',
    'pricing_unit',
    'product_label'
  );

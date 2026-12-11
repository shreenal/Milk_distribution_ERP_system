-- HI-7c: purchase_gst_percentage is frozen on a purchase entry (PD-83), like the rate's
-- pricing_quantity and label. The rate, gatepass date and the three amounts stay editable
-- (PD-23), but the GST % never changes after the first save.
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
    'product_label',
    'purchase_gst_percentage'
  );
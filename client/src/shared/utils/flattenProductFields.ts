/**
 * FIX F13 (consistency review): "flatten an AG-Grid row keyed by
 * `product_{id}[...]` back into a list of {productId, value} pairs, skipping
 * derived/non-editable fields" was implemented separately in
 * VehicleAllocationPage.tsx and PurchasePage.tsx. This does not change the
 * `product_{id}` row convention itself (that's a deliberate, consistently-used
 * AG-Grid binding shape, not the problem) — it only consolidates the parsing
 * logic that both pages need to turn a row back into a save payload.
 */
export function flattenProductFields(
  row: Record<string, unknown>,
  options: { excludeSuffixes?: string[] } = {},
): { productId: number; value: number }[] {
  const excludeSuffixes = options.excludeSuffixes ?? [];

  return Object.entries(row)
    .filter(([field]) => field.startsWith("product_"))
    .filter(
      ([field]) => !excludeSuffixes.some((suffix) => field.endsWith(suffix)),
    )
    .map(([field, value]) => ({
      productId: Number(field.replace("product_", "")),
      value: Number(value ?? 0),
    }));
}

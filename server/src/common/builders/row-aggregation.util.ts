/**
 * FIX F7 (consistency review): the "look up or default to 0, then add" logic
 * for a dynamic `product_{id}` row field was copy-identical in
 * group-summary.builder.ts and allocation-summary.builder.ts. Extracted here
 * so both builders share one implementation of the accumulation rule.
 */
import { toDecimal } from '../utils/money.util.js';

export function accumulateProductField(
  row: Record<string, unknown>,
  productId: number,
  quantity: number,
): void {
  const field = `product_${productId}`;
  const currentValue = typeof row[field] === 'number' ? row[field] : 0;
  // L-2: exact decimal addition (0.1 + 0.2 is 0.3), no float drift.
  row[field] = toDecimal(currentValue).plus(quantity).toNumber();
}

/**
 * FIX F8: "sum numeric fields across a set of rows, skipping identity keys"
 * was implemented separately in group-summary.builder.ts (per-brand totals)
 * and vehicle-allocation.builder.ts (per-grid required totals). Extracted
 * here so both use one implementation.
 */
export function sumNumericFields(
  rows: Record<string, unknown>[],
  excludeKeys: string[],
): Record<string, number> {
  const totals: Record<string, number> = {};

  for (const row of rows) {
    for (const [key, value] of Object.entries(row)) {
      if (excludeKeys.includes(key)) {
        continue;
      }

      totals[key] = toDecimal(totals[key] ?? 0)
        .plus(Number(value ?? 0))
        .toNumber();
    }
  }

  return totals;
}

import { Decimal, Moneyish, toDecimal } from './money.util.js';

export interface LineBilling {
  taxableAmount: number;
  gstAmount: number;
  totalAmount: number;
}

/**
 * PG-1: the one billing rule, used by orders (sales) and purchases alike.
 * `basicRate` is always GST-exclusive.
 *   taxable = round2( round2(quantity) x pricingQuantity x basicRate )
 *   gst     = round2( taxable x gstPercentage / 100 )
 *   total   = taxable + gst            (exact sum, so the three always add up)
 * Rounding is half-up, once per line, on taxable and on gst separately.
 */
export function calculateLineBilling(
  quantity: Moneyish,
  pricingQuantity: Moneyish,
  basicRate: Moneyish,
  gstPercentage: Moneyish,
): LineBilling {
  const taxable = toDecimal(quantity)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .times(toDecimal(pricingQuantity))
    .times(toDecimal(basicRate))
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
  const gst = taxable
    .times(toDecimal(gstPercentage))
    .dividedBy(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP);

  return {
    taxableAmount: taxable.toNumber(),
    gstAmount: gst.toNumber(),
    totalAmount: taxable.plus(gst).toNumber(),
  };
}

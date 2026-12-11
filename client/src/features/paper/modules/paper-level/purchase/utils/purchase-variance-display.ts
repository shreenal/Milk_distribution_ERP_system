/**
 * Pure display formatting only. hasVariance, variance, variancePercentage,
 * and severity are business rules owned by the backend
 * (PurchaseVarianceCalculator) and must always come from
 * PurchaseVarianceMetadata returned by the API — never recomputed here.
 */
export function formatVarianceAmount(variance: number): string {
  return variance > 0 ? `+${variance}` : `${variance}`;
}

export function formatVariancePercentage(variancePercentage: number): string {
  return `${variancePercentage.toFixed(1)}%`;
}

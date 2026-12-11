import type { ProductConfiguration } from "../types/products.types";

// Mirrors backend effective-range.util.ts: ranges are compared on UTC calendar
// days and effective_to is inclusive of its day.
const BUSINESS_TZ = "Asia/Kolkata"; // backend effective-range.util.ts uses IST days
export const businessDate = (value: Date | string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: BUSINESS_TZ }).format(
    new Date(value),
  );
const today = () => businessDate(new Date());

/** Mirrors backend DecimalNumber({ max: 99999999.99, decimals: 2 }). */
export const isValidRate = (v: string) =>
  /^\d{1,8}(\.\d{1,2})?$/.test(v.trim());

export function isRateCurrent(
  effectiveFrom: string,
  effectiveTo: string | null,
): boolean {
  return (
    businessDate(effectiveFrom) <= today() &&
    (!effectiveTo || businessDate(effectiveTo) >= today())
  );
}

/**
 * Check if a rate has expired (its last effective day is before today)
 */
export function isRateExpired(effectiveTo: string | null): boolean {
  if (!effectiveTo) return false;

  return businessDate(effectiveTo) < today();
}

/**
 * Check if a rate is in the future
 */
export function isRateFuture(effectiveFrom: string): boolean {
  return businessDate(effectiveFrom) > today();
}

/**
 * Format a date for display (YYYY-MM-DD)
 */
export function formatDateForDisplay(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-IN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: BUSINESS_TZ,
  });
}

/**
 * Get configuration summary as text
 * Useful for displaying in list view
 */
export function getConfigurationSummary(config: ProductConfiguration): string {
  const status = config.configurationStatus;

  if (status.status === "UNCONFIGURED") {
    return "Not configured";
  }

  const parts: string[] = [];
  parts.push(`${status.activeDistributorCount} distributor(s)`);

  if (status.distributorRatesConfigured) {
    parts.push("rates configured");
  } else {
    parts.push(`${status.missingDistributorRates} missing rates`);
  }

  if (status.clientRatesConfigured) {
    parts.push("client rates set");
  }

  return parts.join(" • ");
}

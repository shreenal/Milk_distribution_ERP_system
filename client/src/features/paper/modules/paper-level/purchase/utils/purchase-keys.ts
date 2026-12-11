import type { DeliverySession } from "@/features/paper/types/paper.types";
import type { SupplyCategory } from "../types/purchase.types";

export function buildVarianceKey(
  vehicleId: number,
  deliverySession: DeliverySession,
  distributorId: number,
  category: SupplyCategory,
  productId: number,
): string {
  // Use pipe-delimited for readability vs. underscores
  // (reduces accidental collision risk if numbers appear adjacent)
  return `${vehicleId}|${deliverySession}|${distributorId}|${category}|${productId}`;
}

/**
 * Extracts components from a variance key
 * Useful for debugging or logging
 */
export function parseVarianceKey(key: string) {
  const [vehicleId, deliverySession, distributorId, category, productId] =
    key.split("|");

  return {
    vehicleId: parseInt(vehicleId, 10),
    deliverySession: deliverySession as DeliverySession,
    distributorId: parseInt(distributorId, 10),
    category: category as SupplyCategory,
    productId: parseInt(productId, 10),
  };
}

import { Injectable } from '@nestjs/common';
import { calculateLineBilling } from '../../../../common/utils/line-billing.util.js';

export interface PurchaseBillingResult {
  taxableAmount: number;
  gstAmount: number;
  /** Total including GST (PD-82). */
  purchaseAmount: number;
}

@Injectable()
export class PurchaseBillingService {
  // PG-1: the same rule as sales. `purchaseRate` is the dairy's basic
  // (GST-exclusive) rate; `gstPercentage` is frozen on the entry (PD-83);
  // `pricingQuantity` is the frozen order-unit conversion. packaging_size /
  // packaging_unit are physical descriptors only and are never used here.
  calculate(
    purchasedQty: number,
    purchaseRate: number,
    gstPercentage: number,
    pricingQuantity: number,
  ): PurchaseBillingResult {
    const r = calculateLineBilling(
      purchasedQty,
      pricingQuantity,
      purchaseRate,
      gstPercentage,
    );
    return {
      taxableAmount: r.taxableAmount,
      gstAmount: r.gstAmount,
      purchaseAmount: r.totalAmount,
    };
  }
}

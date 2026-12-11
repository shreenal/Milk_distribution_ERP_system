import { Injectable } from '@nestjs/common';
import { calculateLineBilling } from '../../../../common/utils/line-billing.util.js';

export interface FinalBillingResult {
  gstAmount: number;
  taxableAmount: number;
  finalBillAmount: number;
}

// PG-1: the sale rate is always a basic (GST-exclusive) rate. There is no
// inclusive/exclusive switch any more; see PRICING_AND_GST_BUSINESS_DECISION.md.
@Injectable()
export class FinalBillingService {
  calculate(
    deliveredQty: number,
    sellingRate: number,
    gstPercentage: number,
    pricingQuantity: number,
  ): FinalBillingResult {
    const r = calculateLineBilling(
      deliveredQty,
      pricingQuantity,
      sellingRate,
      gstPercentage,
    );
    return {
      taxableAmount: r.taxableAmount,
      gstAmount: r.gstAmount,
      finalBillAmount: r.totalAmount,
    };
  }
}

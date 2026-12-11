export type PricingUnit = "L" | "KG";

/** Mirrors the backend `product_order_unit` row (+ order_unit_type include). */
export interface ProductOrderUnit {
  id: number;
  order_unit_type_id: number;
  units_per_order_unit: number;
  /** Prisma Decimal(10,3) is serialised as a string. */
  pricing_quantity: string;
  pricing_unit: PricingUnit;
  created_at: string;

  order_unit_type?: {
    id: number;
    name: string;
  };
}

export interface CreateProductOrderUnitRequest {
  order_unit_type_id: number;
  units_per_order_unit: number;
  pricing_quantity: number;
  pricing_unit: PricingUnit;
}

export interface UpdateProductOrderUnitRequest extends Partial<CreateProductOrderUnitRequest> {}

export type ProductOrderUnitsListResponse = ProductOrderUnit[];

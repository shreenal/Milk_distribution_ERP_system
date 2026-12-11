export interface OrderUnitType {
  id: number;
  name: string;
  created_at: string;
}

export interface CreateOrderUnitTypeRequest {
  name: string;
}

export interface UpdateOrderUnitTypeRequest {
  name?: string;
}

export type OrderUnitTypesListResponse = OrderUnitType[];

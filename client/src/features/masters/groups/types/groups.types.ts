import {
  MasterDistributor,
  Product,
} from "../../products/types/products.types";

export type DeliverySession = "NIGHT" | "MORNING";

export interface GroupVehicle {
  id: number;
  vehicle_number: string;
  vehicle_name: string | null;
}

/** Mirrors the backend `master_group` row (+ master_vehicle include). */
export interface Group {
  id: number;
  name: string;
  is_active: boolean;
  delivery_session: DeliverySession;
  vehicle_id: number | null;
  created_at: string;
  updated_at: string;
  master_vehicle?: GroupVehicle | null;
}

export type GroupsList = Group[];

export interface CreateGroupInput {
  name: string;
  vehicle_id?: number | null;
  delivery_session?: DeliverySession;
  is_active?: boolean;
}

export interface UpdateGroupInput {
  name?: string;
  vehicle_id?: number | null;
  delivery_session?: DeliverySession;
  is_active?: boolean;
}

export type SupplyCategory = "MILK" | "NON_MILK";

export interface DistributorProductPriority {
  id: number;
  group_id: number;
  product_id: number;
  distributor_id: number;
  priority: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;

  group: Group;
  product: Product;
  distributor: MasterDistributor;
}

export interface CreateDistributorProductPriorityInput {
  group_id: number;
  product_id: number;
  distributor_id: number;
  priority: number;
  is_active?: boolean;
}

export interface UpdateDistributorProductPriorityInput {
  group_id?: number;
  product_id?: number;
  distributor_id?: number;
  priority?: number;
  is_active?: boolean;
}

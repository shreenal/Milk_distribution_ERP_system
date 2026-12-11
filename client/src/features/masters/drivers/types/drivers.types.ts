import type { Vehicle } from "../../vehicles/types/vehicles.types";

/** Mirrors the backend `master_driver` row (with `master_vehicle` included) returned by /api/drivers. */
export interface Driver {
  id: number;
  name: string;
  contact: string | null;
  vehicle_id: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
  master_vehicle: Vehicle | null;
}

export interface CreateDriverRequest {
  name: string;
  contact?: string | null;
  vehicle_id?: number | null;
  is_active?: boolean;
}

export interface UpdateDriverRequest {
  name?: string;
  contact?: string | null;
  vehicle_id?: number | null;
  is_active?: boolean;
}

export type DriversListResponse = Driver[];

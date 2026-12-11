import type { OrderPaperStatus } from "@/features/paper/types/paper.types";

import type { DeliverySession } from "@/features/paper/types/paper.types";

export type SupplyCategory = "MILK" | "NON_MILK";

export type VehicleAllocationColumn = {
  headerName: string;
  field?: string;
  editable?: boolean;
  children: VehicleAllocationColumn[];
};

export type VehicleAllocationRow = {
  vehicleId: number;
  vehicleName: string | null;
  [key: string]: string | number | null;
};

export type VehicleAllocationGrid = {
  distributor: {
    id: number;
    name: string;
  };
  category: SupplyCategory;
  brand: {
    id: number;
    name: string;
  };
  columns: VehicleAllocationColumn[];
  rows: VehicleAllocationRow[];
  totals: Record<string, number>;
};

export type VehicleAllocationGroupSummaryRow = {
  groupId: number;
  groupName: string;
  [key: string]: string | number;
};

export type VehicleAllocationGroupSummary = {
  brandId: number;
  brandName: string;
  // The backend returns full product records here; only the id is relied on.
  products: {
    id: number;
  }[];
  columns: VehicleAllocationColumn[];
  rows: VehicleAllocationGroupSummaryRow[];
  totals: Record<string, number>;
};

export type VehicleAllocationWorkflow = {
  status: OrderPaperStatus;
  editable: boolean;
};

// VA-3.4: one line per product with positive demand.
export type AllocationCoverageLine = {
  distributorId: number;
  distributorName: string;
  category: SupplyCategory;
  productId: number;
  productName: string;
  field: string;
  requiredQty: number;
  allocatedQty: number;
  isComplete: boolean;
};

export type VehicleAllocationAnomalyReason =
  "VEHICLE_INACTIVE" | "NOT_REQUIRED" | "LINK_INACTIVE";

// VA-6: a stored row that is invalid (will be removed) or whose requirement changed.
export type StaleAllocationView = {
  kind: "INVALID" | "REQUIREMENT_CHANGED";
  reason: VehicleAllocationAnomalyReason | "REQUIREMENT_CHANGED";
  message: string;
  vehicleId: number;
  vehicleName: string;
  distributorId: number;
  distributorName: string;
  category: SupplyCategory;
  productId: number;
  productName: string;
  allocatedQty: number;
};

// VA-7: evidence of an invalid row that was already removed (FLAGGED).
export type AllocationAnomalyView = {
  id: number;
  reason: VehicleAllocationAnomalyReason;
  message: string;
  vehicleId: number;
  vehicleName: string;
  distributorId: number;
  distributorName: string;
  category: SupplyCategory;
  productId: number;
  productName: string;
  removedQty: number;
  flaggedAt: string;
};

export type VehicleAllocationSubmission = {
  ready: boolean;
  coverageComplete: boolean;
  hasUnresolvedAnomalies: boolean;
  hasDistributorConflict: boolean;
};

export type VehicleAllocationResponse = {
  workflow: VehicleAllocationWorkflow;
  allocations: VehicleAllocationGrid[];
  groupSummaries: Record<number, VehicleAllocationGroupSummary>;
  // null until the first changing save (VA-9.2).
  vehicleAllocationPaperUpdatedAt: string | null;
  completion: {
    isComplete: boolean;
    lines: AllocationCoverageLine[];
  };
  staleAllocations: StaleAllocationView[];
  anomalies: AllocationAnomalyView[];
  submission: VehicleAllocationSubmission;
};

export type SaveVehicleAllocation = {
  vehicleId: number;
  distributorId: number;
  category: SupplyCategory;
  productId: number;
  allocatedQty: number;
};

/**
 * A previously saved allocation the save would remove because it was left out
 * of the payload (VA-5.4). The backend sends names, not just ids.
 */
export type DroppedVehicleAllocation = {
  vehicleId: number;
  vehicleName: string;
  distributorId: number;
  distributorName: string;
  category: SupplyCategory;
  productId: number;
  productName: string;
  allocatedQty: number;
};

/** 400 body when a save omits stored rows and `confirmDeletions` was not set. */
export type VehicleAllocationDeletionConfirmationError = {
  message: string;
  droppedAllocations: DroppedVehicleAllocation[];
  vehicleAllocationPaperUpdatedAt: string | null;
};

export type SaveVehicleAllocationPayload = {
  allocations: SaveVehicleAllocation[];
  session: DeliverySession;
  // VA-9.2: mandatory. Explicit null only while nothing has been saved yet.
  expectedUpdatedAt: string | null;
  confirmDeletions?: boolean;
};

export type ReconcileVehicleAllocationPayload = {
  session: DeliverySession;
  expectedUpdatedAt: string | null;
};

// VA-5.16 / VA-7.4: response of save and reconcile.
export type VehicleAllocationWriteResponse = {
  success: boolean;
  changed: boolean;
  vehicleAllocationPaperUpdatedAt: string | null;
  flaggedAnomalies: number;
  reconciledAnomalies: number;
};

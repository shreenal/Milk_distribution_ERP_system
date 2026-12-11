import { http } from "@/shared/api/http";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";

import type {
  ReconcileVehicleAllocationPayload,
  SaveVehicleAllocationPayload,
  VehicleAllocationResponse,
  VehicleAllocationWriteResponse,
} from "../types/vehicle-allocation.types";

import type { DeliverySession } from "@/features/paper/types/paper.types";

// VA-9.7: the 409 "took too long and nothing was saved" changes nothing on the
// server, so the user's edits are kept. Every other 409 means the allocation
// changed and is reloaded.
export function isTimeoutConflict(error: unknown) {
  return (
    getApiErrorStatus(error) === 409 &&
    getApiErrorMessage(error, "").includes("took too long")
  );
}

export const vehicleAllocationApi = {
  async getPaper(paperId: number, session: DeliverySession) {
    const response = await http.get<VehicleAllocationResponse>(
      `/api/vehicle-allocations/${paperId}/vehicle-allocations`,
      {
        params: {
          session,
        },
      },
    );

    return response.data;
  },

  async save(paperId: number, payload: SaveVehicleAllocationPayload) {
    const response = await http.post<VehicleAllocationWriteResponse>(
      `/api/vehicle-allocations/${paperId}/vehicle-allocations`,
      payload,
    );

    return response.data;
  },

  // VA-7.4: removes invalid rows and closes resolved flags; changes no quantities.
  async reconcile(paperId: number, payload: ReconcileVehicleAllocationPayload) {
    const response = await http.post<VehicleAllocationWriteResponse>(
      `/api/vehicle-allocations/${paperId}/vehicle-allocations/reconcile`,
      payload,
    );

    return response.data;
  },
};

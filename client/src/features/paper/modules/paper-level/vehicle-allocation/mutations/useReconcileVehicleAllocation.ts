import { useMutation, useQueryClient } from "@tanstack/react-query";

import { getApiErrorStatus } from "@/shared/api/error";
import {
  isTimeoutConflict,
  vehicleAllocationApi,
} from "../api/vehicle-allocation.api";
import type { ReconcileVehicleAllocationPayload } from "../types/vehicle-allocation.types";

// VA-7.4
export function useReconcileVehicleAllocation() {
  const queryClient = useQueryClient();

  const invalidate = (paperId: number) =>
    queryClient.invalidateQueries({
      queryKey: ["vehicle-allocation", "paper", paperId],
    });

  return useMutation({
    mutationFn: ({
      paperId,
      payload,
    }: {
      paperId: number;
      payload: ReconcileVehicleAllocationPayload;
    }) => vehicleAllocationApi.reconcile(paperId, payload),

    onSuccess: (data, variables) => {
      invalidate(variables.paperId);

      // VA-13.1: removed allocations change Purchase's stale/orphaned status.
      if (data.changed) {
        queryClient.invalidateQueries({
          queryKey: ["purchase", "paper", variables.paperId],
        });
      }
    },

    // VA-9.7: a timeout 409 saved nothing, so nothing is reloaded.
    onError: (error, variables) => {
      if (getApiErrorStatus(error) === 409 && !isTimeoutConflict(error)) {
        invalidate(variables.paperId);
      }
    },
  });
}

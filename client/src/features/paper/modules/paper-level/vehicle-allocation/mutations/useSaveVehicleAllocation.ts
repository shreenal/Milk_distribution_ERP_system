import { useMutation, useQueryClient } from "@tanstack/react-query";

import { getApiErrorStatus } from "@/shared/api/error";
import {
  isTimeoutConflict,
  vehicleAllocationApi,
} from "../api/vehicle-allocation.api";
import type { SaveVehicleAllocationPayload } from "../types/vehicle-allocation.types";

export function useSaveVehicleAllocation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      paperId,
      payload,
    }: {
      paperId: number;
      payload: SaveVehicleAllocationPayload;
    }) => vehicleAllocationApi.save(paperId, payload),

    onSuccess: (data, variables) => {
      queryClient.invalidateQueries({
        queryKey: ["vehicle-allocation", "paper", variables.paperId],
      });

      // VA-13.1: Purchase derives its stale/orphaned status from allocations
      // at read time, so a cached Purchase grid is outdated after a change.
      if (data.changed) {
        queryClient.invalidateQueries({
          queryKey: ["purchase", "paper", variables.paperId],
        });
      }
    },

    // VA-14.5 / VA-9.7: on a 409 meaning "changed" the data is stale; reload
    // it. A timeout 409 saved nothing, so nothing is reloaded.
    onError: (error, variables) => {
      if (getApiErrorStatus(error) === 409 && !isTimeoutConflict(error)) {
        queryClient.invalidateQueries({
          queryKey: ["vehicle-allocation", "paper", variables.paperId],
        });
      }
    },
  });
}

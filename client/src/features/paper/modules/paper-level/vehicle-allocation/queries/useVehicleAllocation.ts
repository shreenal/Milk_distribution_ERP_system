import { useQuery } from "@tanstack/react-query";

import { vehicleAllocationApi } from "../api/vehicle-allocation.api";
import type { DeliverySession } from "@/features/paper/types/paper.types";

export function useVehicleAllocation(
  paperId: number,
  session: DeliverySession | null,
) {
  return useQuery({
    queryKey: ["vehicle-allocation", "paper", paperId, session],

    queryFn: () => {
      if (!session) {
        throw new Error("Vehicle allocation session is required");
      }

      return vehicleAllocationApi.getPaper(paperId, session);
    },

    enabled: paperId > 0 && session !== null,

    // VA-9.7: no background refetch, so the token cannot change under
    // unsaved edits.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

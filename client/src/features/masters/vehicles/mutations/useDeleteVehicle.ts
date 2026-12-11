import { useMutation, useQueryClient } from "@tanstack/react-query";

import { vehiclesApi } from "../api/vehicles.api";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteVehicle() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => vehiclesApi.delete(id),

    onSuccess: () => {
      toast.add({
        type: "success",
        title: "Vehicle deleted",
      });

      return queryClient.invalidateQueries({
        queryKey: ["vehicles"],
      });
    },

    // 409 messages come from the backend: it already says to reassign or
    // deactivate when groups/drivers use the vehicle.
    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete vehicle",
        description: getApiErrorMessage(error, "Failed to delete vehicle."),
      });
    },
  });
}

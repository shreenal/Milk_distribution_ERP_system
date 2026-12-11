import { useMutation, useQueryClient } from "@tanstack/react-query";

import { vehiclesApi } from "../api/vehicles.api";
import type { UpdateVehicleRequest } from "../types/vehicles.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateVehicle() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateVehicleRequest }) =>
      vehiclesApi.update(id, data),

    // The ["vehicles"] prefix also covers ["vehicles", "active"] and ["vehicles", id].
    // Drivers embed their vehicle, so a renamed or deactivated vehicle must
    // refresh the drivers list too.
    onSuccess: (vehicle) => {
      toast.add({
        type: "success",
        title: "Vehicle updated",
        description: `"${vehicle.vehicle_number}" was saved.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["vehicles"] }),
        queryClient.invalidateQueries({ queryKey: ["drivers"] }),
        queryClient.invalidateQueries({ queryKey: ["groups"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update vehicle",
        description: getApiErrorMessage(error, "Failed to update vehicle."),
      });
    },
  });
}

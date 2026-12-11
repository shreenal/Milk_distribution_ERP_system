import { useMutation, useQueryClient } from "@tanstack/react-query";

import { vehiclesApi } from "../api/vehicles.api";
import type { CreateVehicleRequest } from "../types/vehicles.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateVehicle() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateVehicleRequest) => vehiclesApi.create(data),

    // Returning the promise keeps the mutation pending until the list is
    // refreshed, so the modal closes onto up-to-date data.
    onSuccess: (vehicle) => {
      toast.add({
        type: "success",
        title: "Vehicle created",
        description: `"${vehicle.vehicle_number}" was added.`,
      });

      return queryClient.invalidateQueries({
        queryKey: ["vehicles"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create vehicle",
        description: getApiErrorMessage(error, "Failed to create vehicle."),
      });
    },
  });
}

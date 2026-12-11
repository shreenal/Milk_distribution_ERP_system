import { useMutation, useQueryClient } from "@tanstack/react-query";

import { driversApi } from "../api/drivers.api";
import type { CreateDriverRequest } from "../types/drivers.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateDriver() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDriverRequest) => driversApi.create(data),

    // Returning the promise keeps the mutation pending until the list is
    // refreshed, so the modal closes onto up-to-date data.
    onSuccess: (driver) => {
      toast.add({
        type: "success",
        title: "Driver created",
        description: `"${driver.name}" was added.`,
      });

      return queryClient.invalidateQueries({
        queryKey: ["drivers"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create driver",
        description: getApiErrorMessage(error, "Failed to create driver."),
      });
    },
  });
}

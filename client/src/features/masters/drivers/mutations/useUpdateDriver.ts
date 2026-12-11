import { useMutation, useQueryClient } from "@tanstack/react-query";

import { driversApi } from "../api/drivers.api";
import type { UpdateDriverRequest } from "../types/drivers.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateDriver() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, data }: { id: number; data: UpdateDriverRequest }) =>
      driversApi.update(id, data),

    // The ["drivers"] prefix also covers ["drivers", "active"] and ["drivers", id].
    onSuccess: (driver) => {
      toast.add({
        type: "success",
        title: "Driver updated",
        description: `"${driver.name}" was saved.`,
      });

      return queryClient.invalidateQueries({
        queryKey: ["drivers"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update driver",
        description: getApiErrorMessage(error, "Failed to update driver."),
      });
    },
  });
}

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { driversApi } from "../api/drivers.api";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteDriver() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => driversApi.delete(id),

    onSuccess: () => {
      toast.add({
        type: "success",
        title: "Driver deleted",
      });

      return queryClient.invalidateQueries({
        queryKey: ["drivers"],
      });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete driver",
        description: getApiErrorMessage(error, "Failed to delete driver."),
      });
    },
  });
}

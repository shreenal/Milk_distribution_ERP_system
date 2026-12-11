import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorsApi } from "../api/distributors.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteDistributor() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => distributorsApi.delete(id),

    onSuccess: () => {
      toast.add({
        type: "success",
        title: "Distributor deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["distributors"] }),
        queryClient.invalidateQueries({ queryKey: ["distributors-active"] }),
      ]);
    },

    onError: (error) => {
      // 409: the distributor is referenced by clients, rules, links, purchases...
      const hint =
        getApiErrorStatus(error) === 409
          ? " Mark the distributor as inactive instead."
          : "";

      toast.add({
        type: "error",
        title: "Could not delete distributor",
        description: `${getApiErrorMessage(error, "Failed to delete distributor.")}${hint}`,
      });
    },
  });
}

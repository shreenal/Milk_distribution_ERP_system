import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProductPrioritiesApi } from "../api/distributor-product-priorities.api";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteDistributorProductPriority() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => distributorProductPrioritiesApi.delete(id),

    onSuccess: () => {
      toast.add({ type: "success", title: "Priority deleted" });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["distributor-product-priorities"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["product-configuration"],
        }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete priority",
        description: getApiErrorMessage(error, "Failed to delete priority."),
      });
    },
  });
}

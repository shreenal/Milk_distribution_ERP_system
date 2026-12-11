import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProductPrioritiesApi } from "../api/distributor-product-priorities.api";
import type { UpdateDistributorProductPriorityRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateDistributorProductPriority() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateDistributorProductPriorityRequest;
    }) => distributorProductPrioritiesApi.update(id, data),

    onSuccess: (updatedPriority) => {
      toast.add({ type: "success", title: "Priority updated" });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["distributor-product-priorities"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["product-configuration", updatedPriority.product_id],
        }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update priority",
        description: getApiErrorMessage(error, "Failed to update priority."),
      });
    },
  });
}

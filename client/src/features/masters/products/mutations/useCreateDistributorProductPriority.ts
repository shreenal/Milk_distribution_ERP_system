import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProductPrioritiesApi } from "../api/distributor-product-priorities.api";
import type { CreateDistributorProductPriorityRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateDistributorProductPriority() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDistributorProductPriorityRequest) =>
      distributorProductPrioritiesApi.create(data),

    onSuccess: (_, variables) => {
      toast.add({ type: "success", title: "Priority added" });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["distributor-product-priorities"],
        }),
        queryClient.invalidateQueries({
          queryKey: ["product-configuration", variables.product_id],
        }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not add priority",
        description: getApiErrorMessage(error, "Failed to add priority."),
      });
    },
  });
}

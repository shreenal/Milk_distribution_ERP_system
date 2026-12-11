import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProductPrioritiesApi } from "../api/distributor-product-priorities.api";
import type { CreateDistributorProductPriorityInput } from "../types/groups.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateDistributorProductPriority() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDistributorProductPriorityInput) =>
      distributorProductPrioritiesApi.create(data),

    onSuccess: () => {
      toast.add({ type: "success", title: "Priority added" });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["distributor-product-priorities"],
        }),
        // The product configuration view lists the same priorities.
        queryClient.invalidateQueries({
          queryKey: ["product-configuration"],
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

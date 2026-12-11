import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProductPrioritiesApi } from "../api/distributor-product-priorities.api";
import type { UpdateDistributorProductPriorityInput } from "../types/groups.types";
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
      data: UpdateDistributorProductPriorityInput;
    }) => distributorProductPrioritiesApi.update(id, data),

    onSuccess: () => {
      toast.add({ type: "success", title: "Priority updated" });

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
        title: "Could not update priority",
        description: getApiErrorMessage(error, "Failed to update priority."),
      });
    },
  });
}

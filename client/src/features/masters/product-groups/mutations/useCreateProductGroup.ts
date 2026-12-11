import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productGroupsApi } from "../api/product-groups.api";
import type { CreateProductGroupRequest } from "../types/product-groups.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateProductGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateProductGroupRequest) =>
      productGroupsApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Product group created",
        description: `"${item.name}" was added.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-groups"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create product group",
        description: getApiErrorMessage(
          error,
          "Failed to create product group.",
        ),
      });
    },
  });
}

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productTypesApi } from "../api/product-types.api";
import type { CreateProductTypeRequest } from "../types/product-types.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateProductType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateProductTypeRequest) =>
      productTypesApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Product type created",
        description: `"${item.name}" was added.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-types"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create product type",
        description: getApiErrorMessage(
          error,
          "Failed to create product type.",
        ),
      });
    },
  });
}

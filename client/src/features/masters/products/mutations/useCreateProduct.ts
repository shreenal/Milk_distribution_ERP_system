import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productsApi } from "../api/products.api";
import type { CreateProductRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateProductRequest) => productsApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (product) => {
      toast.add({
        type: "success",
        title: "Product created",
        description: `"${product.name}" was added.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create product",
        description: getApiErrorMessage(error, "Failed to create product."),
      });
    },
  });
}

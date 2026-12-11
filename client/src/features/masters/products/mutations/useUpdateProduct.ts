import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productsApi } from "../api/products.api";
import type { UpdateProductRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateProduct(id: number | null) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: UpdateProductRequest) => {
      if (id === null) {
        throw new Error("Product ID is required");
      }

      return productsApi.update(id, data);
    },

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (product) => {
      toast.add({
        type: "success",
        title: "Product updated",
        description: `"${product.code}" was saved.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
        queryClient.invalidateQueries({
          queryKey: ["distributor-product-links"],
        }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update product",
        description: getApiErrorMessage(error, "Failed to update product."),
      });
    },
  });
}

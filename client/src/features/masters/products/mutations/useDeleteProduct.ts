import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productsApi } from "../api/products.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteProduct() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => productsApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Product deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete product",
        description: `${getApiErrorMessage(error, "Failed to delete product.")}${getApiErrorStatus(error) === 409 ? " Mark the product as inactive instead." : ""}`,
      });
    },
  });
}

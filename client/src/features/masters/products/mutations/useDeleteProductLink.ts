import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productLinksApi } from "../api/product-links.api";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteProductLink(productId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => productLinksApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Distributor link removed",
      });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["product-configuration", productId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["distributor-product-links"],
        }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not remove distributor link",
        description: getApiErrorMessage(
          error,
          "Failed to delete distributor link.",
        ),
      });
    },
  });
}

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productLinksApi } from "../api/product-links.api";
import type { UpdateProductLinkRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateProductLink(productId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateProductLinkRequest;
    }) => productLinksApi.update(id, data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Distributor link updated",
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
        title: "Could not update distributor link",
        description: getApiErrorMessage(
          error,
          "Failed to update distributor link.",
        ),
      });
    },
  });
}

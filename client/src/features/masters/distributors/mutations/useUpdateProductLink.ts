import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProductLinksApi } from "../api/distributor-product-links.api";
import type { UpdateDistributorProductLinkRequest } from "../types/distributors.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateProductLink() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateDistributorProductLinkRequest;
    }) => distributorProductLinksApi.update(id, data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Product link updated",
      });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["distributor-product-links"],
        }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update product link",
        description: getApiErrorMessage(
          error,
          "Failed to update product link.",
        ),
      });
    },
  });
}

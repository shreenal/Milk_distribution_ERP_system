import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProductLinksApi } from "../api/distributor-product-links.api";
import type { CreateDistributorProductLinkRequest } from "../types/distributors.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateProductLink() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDistributorProductLinkRequest) =>
      distributorProductLinksApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Product link added",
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
        title: "Could not add product link",
        description: getApiErrorMessage(error, "Failed to add product link."),
      });
    },
  });
}

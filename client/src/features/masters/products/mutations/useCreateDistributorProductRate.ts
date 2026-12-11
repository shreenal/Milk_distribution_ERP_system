import { useMutation, useQueryClient } from "@tanstack/react-query";

import { DistributorProductRatesApi } from "../api/distributor-product-rates.api";
import type { CreateDistributorProductRateRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateDistributorProductRate(productId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDistributorProductRateRequest) =>
      DistributorProductRatesApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Distributor rate added",
      });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["product-configuration", productId],
        }),
        queryClient.invalidateQueries({
          queryKey: ["distributor-product-rates"],
        }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not add distributor rate",
        description: getApiErrorMessage(
          error,
          "Failed to add distributor rate.",
        ),
      });
    },
  });
}

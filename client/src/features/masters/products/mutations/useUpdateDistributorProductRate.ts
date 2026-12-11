import { useMutation, useQueryClient } from "@tanstack/react-query";

import { DistributorProductRatesApi } from "../api/distributor-product-rates.api";
import type { UpdateDistributorProductRateRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateDistributorProductRate(productId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateDistributorProductRateRequest;
    }) => DistributorProductRatesApi.update(id, data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Distributor rate updated",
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
        title: "Could not update distributor rate",
        description: getApiErrorMessage(
          error,
          "Failed to update distributor rate.",
        ),
      });
    },
  });
}

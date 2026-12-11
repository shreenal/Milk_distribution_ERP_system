import { useMutation, useQueryClient } from "@tanstack/react-query";

import { distributorProductRatesApi } from "../api/distributor-product-rates.api";
import type { CreateDistributorProductRateRequest } from "../types/distributors.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateProductRate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateDistributorProductRateRequest) =>
      distributorProductRatesApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Distributor rate added",
      });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["distributor-product-rates"],
        }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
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

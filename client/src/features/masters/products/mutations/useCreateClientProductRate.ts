import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ClientProductRatesApi } from "../api/client-product-rates.api";
import type { CreateClientProductRateRequest } from "../types/products.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateClientProductRate(productId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateClientProductRateRequest) =>
      ClientProductRatesApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Client rate added",
      });

      return Promise.all([
        queryClient.invalidateQueries({
          queryKey: ["product-configuration", productId],
        }),
        queryClient.invalidateQueries({ queryKey: ["client-product-rates"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not add client rate",
        description: getApiErrorMessage(error, "Failed to add client rate."),
      });
    },
  });
}

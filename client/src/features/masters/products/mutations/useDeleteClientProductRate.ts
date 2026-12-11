import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ClientProductRatesApi } from "../api/client-product-rates.api";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteClientProductRate(productId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => ClientProductRatesApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Client rate deleted",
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
        title: "Could not delete client rate",
        description: getApiErrorMessage(error, "Failed to delete client rate."),
      });
    },
  });
}

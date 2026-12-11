import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ClientProductRatesApi } from "../api/client-product-rates.api";
import type { CreateClientProductRateRequest } from "../types/client.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateClientProductRate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateClientProductRateRequest) =>
      ClientProductRatesApi.create(data),

    // The ["client-product-rates"] prefix also covers ["client-product-rates", "active"].
    onSuccess: () => {
      toast.add({ type: "success", title: "Client rate added" });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["client-product-rates"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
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

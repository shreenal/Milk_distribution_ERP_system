import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ClientProductRatesApi } from "../api/client-product-rates.api";
import type { UpdateClientProductRateRequest } from "../types/client.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateClientProductRate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateClientProductRateRequest;
    }) => ClientProductRatesApi.update(id, data),

    onSuccess: () => {
      toast.add({ type: "success", title: "Client rate updated" });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["client-product-rates"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update client rate",
        description: getApiErrorMessage(error, "Failed to update client rate."),
      });
    },
  });
}

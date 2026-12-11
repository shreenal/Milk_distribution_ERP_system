import { useMutation, useQueryClient } from "@tanstack/react-query";

import { ClientProductRatesApi } from "../api/client-product-rates.api";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteClientProductRate() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => ClientProductRatesApi.delete(id),

    onSuccess: () => {
      toast.add({ type: "success", title: "Client rate deleted" });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["client-product-rates"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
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

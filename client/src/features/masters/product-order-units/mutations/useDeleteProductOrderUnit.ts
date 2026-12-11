import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productOrderUnitsApi } from "../api/product-order-units.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteProductOrderUnit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => productOrderUnitsApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Product order unit deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-order-units"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete product order unit",
        description: `${getApiErrorMessage(error, "Failed to delete product order unit.")}${getApiErrorStatus(error) === 409 ? " It is still used by products." : ""}`,
      });
    },
  });
}

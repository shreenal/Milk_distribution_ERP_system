import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productTypesApi } from "../api/product-types.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteProductType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => productTypesApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Product type deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-types"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete product type",
        description: `${getApiErrorMessage(error, "Failed to delete product type.")}${getApiErrorStatus(error) === 409 ? " It is still used by products or tray rules." : ""}`,
      });
    },
  });
}

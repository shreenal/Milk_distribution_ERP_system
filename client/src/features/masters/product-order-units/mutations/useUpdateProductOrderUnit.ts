import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productOrderUnitsApi } from "../api/product-order-units.api";
import type { UpdateProductOrderUnitRequest } from "../types/product-order-units.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateProductOrderUnit() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateProductOrderUnitRequest;
    }) => productOrderUnitsApi.update(id, data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Product order unit updated",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-order-units"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update product order unit",
        description: getApiErrorMessage(
          error,
          "Failed to update product order unit.",
        ),
      });
    },
  });
}

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { orderUnitTypesApi } from "../api/order-unit-types.api";
import type { UpdateOrderUnitTypeRequest } from "../types/order-unit-types.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateOrderUnitType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateOrderUnitTypeRequest;
    }) => orderUnitTypesApi.update(id, data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Order unit type updated",
        description: `"${item.name}" was saved.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["order-unit-types"] }),
        queryClient.invalidateQueries({ queryKey: ["product-order-units"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update order unit type",
        description: getApiErrorMessage(
          error,
          "Failed to update order unit type.",
        ),
      });
    },
  });
}

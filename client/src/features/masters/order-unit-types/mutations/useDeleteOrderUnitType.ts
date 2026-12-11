import { useMutation, useQueryClient } from "@tanstack/react-query";

import { orderUnitTypesApi } from "../api/order-unit-types.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteOrderUnitType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => orderUnitTypesApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Order unit type deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["order-unit-types"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete order unit type",
        description: `${getApiErrorMessage(error, "Failed to delete order unit type.")}${getApiErrorStatus(error) === 409 ? " It is still used by product order units." : ""}`,
      });
    },
  });
}

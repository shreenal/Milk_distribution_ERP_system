import { useMutation, useQueryClient } from "@tanstack/react-query";

import { orderUnitTypesApi } from "../api/order-unit-types.api";
import type { CreateOrderUnitTypeRequest } from "../types/order-unit-types.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useCreateOrderUnitType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (data: CreateOrderUnitTypeRequest) =>
      orderUnitTypesApi.create(data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Order unit type created",
        description: `"${item.name}" was added.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["order-unit-types"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not create order unit type",
        description: getApiErrorMessage(
          error,
          "Failed to create order unit type.",
        ),
      });
    },
  });
}

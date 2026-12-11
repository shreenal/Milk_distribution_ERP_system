import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productTypesApi } from "../api/product-types.api";
import type { UpdateProductTypeRequest } from "../types/product-types.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateProductType() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: number;
      data: UpdateProductTypeRequest;
    }) => productTypesApi.update(id, data),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (item) => {
      toast.add({
        type: "success",
        title: "Product type updated",
        description: `"${item.name}" was saved.`,
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-types"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
        queryClient.invalidateQueries({ queryKey: ["tray-rules"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update product type",
        description: getApiErrorMessage(
          error,
          "Failed to update product type.",
        ),
      });
    },
  });
}

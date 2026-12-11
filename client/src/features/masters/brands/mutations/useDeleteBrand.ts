import { useMutation, useQueryClient } from "@tanstack/react-query";

import { brandsApi } from "../api/brands.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteBrand() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => brandsApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Brand deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["brands"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["product-types"] }),
        queryClient.invalidateQueries({ queryKey: ["trays"] }),
        queryClient.invalidateQueries({ queryKey: ["product-configuration"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete brand",
        description: `${getApiErrorMessage(error, "Failed to delete brand.")}${getApiErrorStatus(error) === 409 ? " Mark the brand as inactive instead." : ""}`,
      });
    },
  });
}

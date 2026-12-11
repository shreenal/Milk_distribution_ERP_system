import { useMutation, useQueryClient } from "@tanstack/react-query";

import { productGroupsApi } from "../api/product-groups.api";
import { getApiErrorMessage, getApiErrorStatus } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteProductGroup() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: number) => productGroupsApi.delete(id),

    // Returning the promise keeps the mutation pending until the lists are
    // refreshed, so dialogs close onto up-to-date data.
    onSuccess: (_) => {
      toast.add({
        type: "success",
        title: "Product group deleted",
      });

      return Promise.all([
        queryClient.invalidateQueries({ queryKey: ["product-groups"] }),
      ]);
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not delete product group",
        description: `${getApiErrorMessage(error, "Failed to delete product group.")}${getApiErrorStatus(error) === 409 ? " It is still used by products, tray rules or procurement rules." : ""}`,
      });
    },
  });
}

import { useMutation, useQueryClient } from "@tanstack/react-query";

import { clientCategoriesApi } from "../api/client-categories.api";
import type { SupplyCategory } from "../types/client.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useDeleteClientCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      clientId,
      category,
    }: {
      clientId: number;
      category: SupplyCategory;
    }) => clientCategoriesApi.delete(clientId, category),

    onSuccess: () => {
      toast.add({ type: "success", title: "Purchase category removed" });

      return queryClient.invalidateQueries({ queryKey: ["client-categories"] });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not remove purchase category",
        description: getApiErrorMessage(
          error,
          "Failed to remove purchase category.",
        ),
      });
    },
  });
}

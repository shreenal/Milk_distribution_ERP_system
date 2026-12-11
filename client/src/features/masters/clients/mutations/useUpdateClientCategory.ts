import { useMutation, useQueryClient } from "@tanstack/react-query";

import { clientCategoriesApi } from "../api/client-categories.api";
import type {
  SupplyCategory,
  UpdateClientCategoryRequest,
} from "../types/client.types";
import { getApiErrorMessage } from "@/shared/api/error";
import { toast } from "@/shared/components/ui/toast";

export function useUpdateClientCategory() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      clientId,
      category,
      data,
    }: {
      clientId: number;
      category: SupplyCategory;
      data: UpdateClientCategoryRequest;
    }) => clientCategoriesApi.update(clientId, category, data),

    onSuccess: () => {
      toast.add({ type: "success", title: "Supplier updated" });

      return queryClient.invalidateQueries({ queryKey: ["client-categories"] });
    },

    onError: (error) => {
      toast.add({
        type: "error",
        title: "Could not update supplier",
        description: getApiErrorMessage(error, "Failed to update supplier."),
      });
    },
  });
}
